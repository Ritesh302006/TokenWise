import { describe, expect, it } from 'vitest';
import { getModelById } from '../data/pricingCatalog';
import { WorkloadInputSchema, type WorkloadInput } from '../types/tokenwise';
import {
  analyzePortfolio,
  analyzeWorkload,
  calculateBaselineCost,
  calculateCommittedCapacitySavings,
} from './costEngine';

function makeWorkload(overrides: Partial<WorkloadInput> = {}): WorkloadInput {
  return {
    id: 'w-1',
    name: 'Support Chatbot',
    provider: 'openai',
    modelId: 'openai-gpt-4.1',
    monthlyRequests: 40_000,
    avgInputTokens: 2_000,
    avgOutputTokens: 500,
    taskType: 'chat',
    qualityRequirement: 'good_enough',
    repeatedPrefixPct: 50,
    batchEligiblePct: 0,
    ...overrides,
  };
}

describe('Cost Calculation Engine', () => {
  it('1. calculates exact baseline monthly input and output token costs', () => {
    const gpt41 = getModelById('openai-gpt-4.1')!;
    // 40,000 * 2,000 = 80M input ($2.00/1M = $160), 40,000 * 500 = 20M output ($8.00/1M = $160) -> $320
    const cost = calculateBaselineCost(
      { monthlyRequests: 40_000, avgInputTokens: 2_000, avgOutputTokens: 500 },
      gpt41
    );
    expect(cost.inputCost).toBeCloseTo(160, 4);
    expect(cost.outputCost).toBeCloseTo(160, 4);
    expect(cost.totalCost).toBeCloseTo(320, 4);
  });

  it('2. handles zero monthly requests without NaN or negative costs', () => {
    const result = analyzeWorkload(makeWorkload({ monthlyRequests: 0 }));
    expect(result.currentMonthlyCost).toBe(0);
    expect(result.optimizedMonthlyCost).toBe(0);
    expect(result.monthlySavings).toBe(0);
    expect(result.percentageReduction).toBe(0);
  });

  it('3. throws a descriptive error when pricing for an unknown model ID is requested', () => {
    expect(() =>
      analyzeWorkload(makeWorkload({ modelId: 'non-existent-model-999' }))
    ).toThrow(/Unknown model pricing ID/);
  });

  it('4. respects quality requirements (must_stay_frontier vs cheapest_that_works)', () => {
    const frontierOnly = analyzeWorkload(
      makeWorkload({
        provider: 'anthropic',
        modelId: 'anthropic-claude-opus',
        taskType: 'code_generation',
        qualityRequirement: 'must_stay_frontier',
      })
    );
    expect(frontierOnly.recommendedModel.tier).toBe('frontier');

    const cheapestAllowed = analyzeWorkload(
      makeWorkload({
        provider: 'anthropic',
        modelId: 'anthropic-claude-opus',
        taskType: 'classification_extraction',
        qualityRequirement: 'cheapest_that_works',
      })
    );
    expect(cheapestAllowed.recommendedModel.tier).toBe('small');
    expect(cheapestAllowed.monthlySavings).toBeGreaterThan(frontierOnly.monthlySavings);
  });

  it('5. returns up to three suitable model alternatives sorted by monthly cost', () => {
    const result = analyzeWorkload(makeWorkload());
    expect(result.topAlternatives.length).toBe(3);
    expect(result.topAlternatives[0].monthlyCost).toBeLessThanOrEqual(
      result.topAlternatives[1].monthlyCost
    );
    expect(result.topAlternatives[1].monthlyCost).toBeLessThanOrEqual(
      result.topAlternatives[2].monthlyCost
    );
  });

  it('6. NEVER double-counts savings across downgrade, batch, caching, and routing', () => {
    // Extreme overlap edge case: 100% repeated prefix AND 100% batch eligible
    const fullOverlap = analyzeWorkload(
      makeWorkload({
        provider: 'openai',
        modelId: 'openai-gpt-4.1',
        monthlyRequests: 100_000,
        avgInputTokens: 4_000,
        avgOutputTokens: 1_000,
        qualityRequirement: 'must_stay_frontier',
        repeatedPrefixPct: 100,
        batchEligiblePct: 100,
      })
    );

    const leverSum =
      fullOverlap.levers.modelDowngradeSavings +
      fullOverlap.levers.batchPricingSavings +
      fullOverlap.levers.promptCachingSavings +
      fullOverlap.levers.modelRoutingSavings;

    expect(fullOverlap.monthlySavings).toBeCloseTo(leverSum, 6);
    expect(fullOverlap.currentMonthlyCost - fullOverlap.monthlySavings).toBeCloseTo(
      fullOverlap.optimizedMonthlyCost,
      6
    );
    // Because 100% of traffic is in the Batch bucket, real-time caching and routing must be 0
    expect(fullOverlap.levers.promptCachingSavings).toBe(0);
    expect(fullOverlap.levers.modelRoutingSavings).toBe(0);
    expect(fullOverlap.optimizedMonthlyCost).toBeGreaterThan(0);

    // Partial split (50% batch, 80% prefix): real-time caching + routing only touch remaining 50%
    const splitTraffic = analyzeWorkload(
      makeWorkload({
        provider: 'openai',
        modelId: 'openai-gpt-4.1',
        monthlyRequests: 100_000,
        avgInputTokens: 4_000,
        avgOutputTokens: 1_000,
        qualityRequirement: 'must_stay_frontier',
        repeatedPrefixPct: 80,
        batchEligiblePct: 50,
      })
    );
    expect(splitTraffic.optimizedMonthlyCost).toBeGreaterThan(0);
    expect(splitTraffic.monthlySavings).toBeLessThan(splitTraffic.currentMonthlyCost);
  });

  it('7. triggers Meterline recommendation above $1,000/mo savings and efficient notice below $50/mo', () => {
    const highSpend = analyzePortfolio([
      makeWorkload({
        provider: 'anthropic',
        modelId: 'anthropic-claude-opus',
        monthlyRequests: 250_000,
        avgInputTokens: 3_000,
        avgOutputTokens: 800,
      }),
    ]);
    expect(highSpend.totalMonthlySavings).toBeGreaterThan(1000);
    expect(highSpend.businessRecommendation).toBe('introduce_meterline');
    expect(highSpend.totalHypotheticalCommittedSavings).toBeCloseTo(
      calculateCommittedCapacitySavings(highSpend.totalOptimizedMonthlyCost),
      4
    );

    const lowSpend = analyzePortfolio([
      makeWorkload({
        provider: 'groq',
        modelId: 'groq-gpt-oss-20b',
        monthlyRequests: 10_000,
        avgInputTokens: 500,
        avgOutputTokens: 150,
        qualityRequirement: 'cheapest_that_works',
        repeatedPrefixPct: 0,
        batchEligiblePct: 0,
      }),
    ]);
    expect(lowSpend.totalMonthlySavings).toBeLessThan(50);
    expect(lowSpend.businessRecommendation).toBe('already_efficient');
  });

  it('8. rejects invalid workload inputs via Zod schema validation', () => {
    const invalid = WorkloadInputSchema.safeParse(
      makeWorkload({ monthlyRequests: -50, avgInputTokens: 0, batchEligiblePct: 120 })
    );
    expect(invalid.success).toBe(false);
  });
});
