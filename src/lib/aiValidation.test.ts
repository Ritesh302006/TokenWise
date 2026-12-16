import { describe, expect, it } from 'vitest';
import { resolveModelMatch, validateAndNormalizeAiExtraction } from './aiExtractionSchema';
import { extractWorkloadLocally } from './localExtractor';

describe('Workload Extraction & Schema Validation', () => {
  it('9. validates structured extraction and flags missing/inferred fields', () => {
    const rawPayload = {
      name: 'Customer Support Chatbot',
      provider: 'openai',
      modelId: 'GPT-4.1',
      monthlyRequests: 40000,
      avgInputTokens: 2000,
      avgOutputTokens: 500,
      taskType: 'chat',
      qualityRequirement: null,
      repeatedPrefixPct: null,
      batchEligiblePct: null,
      inferredFields: ['taskType'],
      missingFields: ['qualityRequirement'],
    };

    const result = validateAndNormalizeAiExtraction(rawPayload, 'ext-test');
    expect(result.draftWorkload.id).toBe('ext-test');
    expect(result.draftWorkload.provider).toBe('openai');
    expect(result.draftWorkload.modelId).toBe('openai-gpt-4.1');
    expect(result.draftWorkload.monthlyRequests).toBe(40_000);
    expect(result.inferredFields).toContain('qualityRequirement');
    expect(result.inferredFields).toContain('repeatedPrefixPct');
  });

  it('10. rejects malformed extraction payloads via Zod and catches wrong types', () => {
    expect(() =>
      validateAndNormalizeAiExtraction({
        provider: 'unknown-vendor',
        modelId: 'mystery-llm',
        monthlyRequests: 'forty thousand',
      })
    ).toThrow(/failed schema validation/);
  });

  it('11. handles fuzzy model matching and safely applies manual fallback defaults when fields are null', () => {
    const fuzzy = resolveModelMatch('anthropic', 'Claude Sonnet 4.5');
    expect(fuzzy.matchedExactly).toBe(true);
    expect(fuzzy.modelId).toBe('anthropic-claude-sonnet');

    const partialExtraction = validateAndNormalizeAiExtraction({
      name: 'Document Summarizer',
      provider: 'google',
      modelId: null,
      monthlyRequests: null,
      avgInputTokens: null,
      avgOutputTokens: null,
      taskType: 'summarization',
      qualityRequirement: 'good_enough',
      repeatedPrefixPct: 0,
      batchEligiblePct: 50,
      inferredFields: [],
      missingFields: [],
    });

    expect(partialExtraction.missingFields).toContain('modelId');
    expect(partialExtraction.missingFields).toContain('monthlyRequests');
    expect(partialExtraction.missingFields).toContain('avgInputTokens');
    expect(partialExtraction.draftWorkload.monthlyRequests).toBeGreaterThan(0);
  });

  it('12. extracts natural-language workloads deterministically without external APIs', () => {
    const res = extractWorkloadLocally(
      'I run a customer support chatbot using GPT-4.1. It receives 40,000 requests per month, with around 2,000 input tokens and 500 output tokens per request.'
    );
    expect(res.draftWorkload.provider).toBe('openai');
    expect(res.draftWorkload.modelId).toBe('openai-gpt-4.1');
    expect(res.draftWorkload.monthlyRequests).toBe(40_000);
    expect(res.draftWorkload.avgInputTokens).toBe(2_000);
    expect(res.draftWorkload.avgOutputTokens).toBe(500);
    expect(res.draftWorkload.taskType).toBe('chat');
    expect(res.missingFields.length).toBe(0);

    const batchRes = extractWorkloadLocally(
      'Nightly invoice extraction with Claude Sonnet, 120k requests per month, 3500 input tokens, 400 output tokens, 80% batch, cheapest'
    );
    expect(batchRes.draftWorkload.provider).toBe('anthropic');
    expect(batchRes.draftWorkload.modelId).toBe('anthropic-claude-sonnet');
    expect(batchRes.draftWorkload.monthlyRequests).toBe(120_000);
    expect(batchRes.draftWorkload.batchEligiblePct).toBe(80);
    expect(batchRes.draftWorkload.qualityRequirement).toBe('cheapest_that_works');
  });
});
