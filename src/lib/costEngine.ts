import { MODEL_CATALOG, getModelById } from '../data/pricingCatalog';
import type {
  ModelAlternative,
  ModelPricing,
  ModelTier,
  PortfolioAnalysis,
  QualityRequirement,
  TaskType,
  WorkloadAnalysis,
  WorkloadInput,
} from '../types/tokenwise';

/**
 * Optimization order & anti-double-counting methodology:
 * 1. Baseline: Compute exact monthly input + output cost on currentModel.
 * 2. Model Downgrade (Guaranteed): Select the cheapest qualifying model for task + quality tier.
 *    If no qualifying model is cheaper than currentModel, keep currentModel (savings = $0).
 * 3. Partition monthly traffic into two disjoint buckets so discounts NEVER overlap:
 *    - Batch-eligible share (batchEligiblePct%) -> Batch Pricing (Guaranteed).
 *    - Real-time share (100 - batchEligiblePct)% -> Prompt Caching (Estimated) on repeated prefix,
 *      followed by Model Routing (Estimated) on remaining non-cached real-time spend.
 * 4. Committed Capacity (Hypothetical): Meterline's assumed 20% discount on post-optimization spend,
 *    reported separately so guaranteed/estimated savings are never conflated with hypothetical offers.
 */

export const METERLINE_COMMITTED_DISCOUNT = 0.2;
export const ESTIMATED_ROUTING_SIMPLE_SHARE = 0.4;
export const CACHE_WRITE_REFRESH_RATIO = 0.02; // 1 write per ~50 hits on repeated system/RAG prefixes

const ALLOWED_TIERS_BY_QUALITY: Record<QualityRequirement, ModelTier[]> = {
  must_stay_frontier: ['frontier'],
  good_enough: ['frontier', 'mid_tier'],
  cheapest_that_works: ['frontier', 'mid_tier', 'small'],
};

export function isModelEligibleForTaskAndQuality(
  model: ModelPricing,
  taskType: TaskType,
  qualityRequirement: QualityRequirement
): boolean {
  const allowedTiers = ALLOWED_TIERS_BY_QUALITY[qualityRequirement];
  if (!allowedTiers.includes(model.tier)) {
    return false;
  }
  // For complex agentic or code generation with strict quality, require recommended task alignment
  if (
    qualityRequirement !== 'cheapest_that_works' &&
    (taskType === 'agentic_multistep' || taskType === 'code_generation')
  ) {
    return model.recommendedTasks.includes(taskType);
  }
  return true;
}

export function calculateBaselineCost(
  workload: Pick<WorkloadInput, 'monthlyRequests' | 'avgInputTokens' | 'avgOutputTokens'>,
  model: ModelPricing
): { inputCost: number; outputCost: number; totalCost: number } {
  if (workload.monthlyRequests <= 0) {
    return { inputCost: 0, outputCost: 0, totalCost: 0 };
  }
  const inputTokensM = (workload.monthlyRequests * workload.avgInputTokens) / 1_000_000;
  const outputTokensM = (workload.monthlyRequests * workload.avgOutputTokens) / 1_000_000;
  const inputCost = inputTokensM * model.inputPer1M;
  const outputCost = outputTokensM * model.outputPer1M;
  return {
    inputCost,
    outputCost,
    totalCost: inputCost + outputCost,
  };
}

export function findRecommendedModel(
  workload: WorkloadInput,
  currentModel: ModelPricing
): { recommendedModel: ModelPricing; downgradeSavings: number; reason: string } {
  const baseline = calculateBaselineCost(workload, currentModel);
  if (baseline.totalCost === 0) {
    return {
      recommendedModel: currentModel,
      downgradeSavings: 0,
      reason: 'Zero monthly requests recorded; no model change recommended.',
    };
  }

  const candidates = MODEL_CATALOG.filter((candidate) =>
    isModelEligibleForTaskAndQuality(candidate, workload.taskType, workload.qualityRequirement)
  )
    .map((candidate) => ({
      model: candidate,
      cost: calculateBaselineCost(workload, candidate).totalCost,
    }))
    .sort((a, b) => a.cost - b.cost);

  const cheapest = candidates[0];
  if (!cheapest || cheapest.cost >= baseline.totalCost - 0.005) {
    return {
      recommendedModel: currentModel,
      downgradeSavings: 0,
      reason: `${currentModel.name} is already the lowest-cost model meeting your ${workload.qualityRequirement.replaceAll('_', ' ')} quality bar.`,
    };
  }

  const savings = baseline.totalCost - cheapest.cost;
  const pct = ((savings / baseline.totalCost) * 100).toFixed(0);

  return {
    recommendedModel: cheapest.model,
    downgradeSavings: savings,
    reason: `Switching from ${currentModel.name} to ${cheapest.model.providerName} ${cheapest.model.name} (${cheapest.model.tier.replace('_', '-')} tier) preserves your quality target for ${workload.taskType.replaceAll('_', ' ')} while cutting base token spend by ${pct}%.`,
  };
}

export function calculatePromptCachingSavings(
  workload: WorkloadInput,
  model: ModelPricing,
  realtimeTrafficShare: number
): number {
  if (
    !model.supportsPromptCaching ||
    workload.monthlyRequests <= 0 ||
    workload.repeatedPrefixPct <= 0 ||
    realtimeTrafficShare <= 0
  ) {
    return 0;
  }

  const prefixTokensPerReq = workload.avgInputTokens * (workload.repeatedPrefixPct / 100);
  if (model.minCacheTokens > 0 && prefixTokensPerReq < model.minCacheTokens) {
    return 0;
  }

  const cachedTokensM =
    (workload.monthlyRequests * realtimeTrafficShare * prefixTokensPerReq) / 1_000_000;
  const standardCost = cachedTokensM * model.inputPer1M;
  const writeTokensM = cachedTokensM * CACHE_WRITE_REFRESH_RATIO;
  const readTokensM = cachedTokensM * (1 - CACHE_WRITE_REFRESH_RATIO);
  const cachedCost = writeTokensM * model.cacheWritePer1M + readTokensM * model.cacheReadPer1M;

  return Math.max(0, standardCost - cachedCost);
}

export function calculateBatchSavings(
  postDowngradeTotalCost: number,
  model: ModelPricing,
  batchEligiblePct: number
): number {
  if (!model.supportsBatch || model.batchDiscountPct <= 0 || batchEligiblePct <= 0 || postDowngradeTotalCost <= 0) {
    return 0;
  }
  const batchShare = Math.min(100, Math.max(0, batchEligiblePct)) / 100;
  return postDowngradeTotalCost * batchShare * (model.batchDiscountPct / 100);
}

export function calculateModelRoutingSavings(
  workload: WorkloadInput,
  recommendedModel: ModelPricing,
  remainingRealtimeCostAfterCaching: number,
  realtimeShare: number
): number {
  if (
    remainingRealtimeCostAfterCaching <= 0 ||
    realtimeShare <= 0 ||
    recommendedModel.tier === 'small' ||
    workload.qualityRequirement === 'cheapest_that_works'
  ) {
    return 0;
  }

  // Routing only applies to interactive multi-complexity tasks where ~40% of queries are straightforward
  const routableTasks: TaskType[] = ['chat', 'rag_qa', 'summarization', 'agentic_multistep', 'code_generation'];
  if (!routableTasks.includes(workload.taskType)) {
    return 0;
  }

  const smallCandidates = MODEL_CATALOG.filter((m) => m.tier === 'small').sort(
    (a, b) =>
      calculateBaselineCost(workload, a).totalCost -
      calculateBaselineCost(workload, b).totalCost
  );
  const routerTarget = smallCandidates[0];
  if (!routerTarget) {
    return 0;
  }

  const recommendedRealtimeBase =
    calculateBaselineCost(workload, recommendedModel).totalCost * realtimeShare;
  if (recommendedRealtimeBase <= 0) {
    return 0;
  }

  const smallRealtimeBase =
    calculateBaselineCost(workload, routerTarget).totalCost * realtimeShare;

  // Apply the effective unit-cost reduction ratio onto remaining post-caching real-time spend
  // so already-cached dollars are NEVER discounted a second time.
  const unitReductionRatio = Math.max(0, (recommendedRealtimeBase - smallRealtimeBase) / recommendedRealtimeBase);
  return remainingRealtimeCostAfterCaching * ESTIMATED_ROUTING_SIMPLE_SHARE * unitReductionRatio;
}

export function calculateCommittedCapacitySavings(postOptimizationCost: number): number {
  if (postOptimizationCost <= 0) {
    return 0;
  }
  return postOptimizationCost * METERLINE_COMMITTED_DISCOUNT;
}

export function getTopAlternatives(
  workload: WorkloadInput,
  currentModel: ModelPricing,
  baselineCost: number
): ModelAlternative[] {
  return MODEL_CATALOG.filter(
    (m) =>
      m.id !== currentModel.id &&
      isModelEligibleForTaskAndQuality(m, workload.taskType, workload.qualityRequirement)
  )
    .map((model) => {
      const monthlyCost = calculateBaselineCost(workload, model).totalCost;
      const monthlySavings = baselineCost - monthlyCost;
      const savingsPct = baselineCost > 0 ? (monthlySavings / baselineCost) * 100 : 0;
      return {
        model,
        monthlyCost,
        monthlySavings,
        savingsPct,
        tradeOffExplanation: `${model.benchmarkSummary} (${model.notes})`,
      };
    })
    .sort((a, b) => a.monthlyCost - b.monthlyCost)
    .slice(0, 3);
}

export function analyzeWorkload(workload: WorkloadInput): WorkloadAnalysis {
  const currentModel = getModelById(workload.modelId);
  if (!currentModel) {
    throw new Error(`Unknown model pricing ID: ${workload.modelId}`);
  }

  const baseline = calculateBaselineCost(workload, currentModel);
  const { recommendedModel, downgradeSavings, reason } = findRecommendedModel(workload, currentModel);

  const postDowngradeCost = Math.max(0, baseline.totalCost - downgradeSavings);
  const batchShare = Math.min(100, Math.max(0, workload.batchEligiblePct)) / 100;
  const realtimeShare = 1 - batchShare;

  const batchPricingSavings = calculateBatchSavings(
    postDowngradeCost,
    recommendedModel,
    workload.batchEligiblePct
  );

  const promptCachingSavings = calculatePromptCachingSavings(
    workload,
    recommendedModel,
    realtimeShare
  );

  const realtimeCostBeforeCaching = postDowngradeCost * realtimeShare;
  const remainingRealtimeAfterCaching = Math.max(0, realtimeCostBeforeCaching - promptCachingSavings);

  const modelRoutingSavings = calculateModelRoutingSavings(
    workload,
    recommendedModel,
    remainingRealtimeAfterCaching,
    realtimeShare
  );

  const totalSavings =
    downgradeSavings + batchPricingSavings + promptCachingSavings + modelRoutingSavings;
  const optimizedMonthlyCost = Math.max(0, baseline.totalCost - totalSavings);
  const hypotheticalCommittedSavings = calculateCommittedCapacitySavings(optimizedMonthlyCost);
  const optimizedWithCommittedCost = Math.max(
    0,
    optimizedMonthlyCost - hypotheticalCommittedSavings
  );

  const guaranteedMonthlySavings = downgradeSavings + batchPricingSavings;
  const estimatedMonthlySavings = promptCachingSavings + modelRoutingSavings;
  const percentageReduction =
    baseline.totalCost > 0 ? (totalSavings / baseline.totalCost) * 100 : 0;

  const tradeOffs: string[] = [];
  if (recommendedModel.id !== currentModel.id) {
    tradeOffs.push(
      `Moving from ${currentModel.name} to ${recommendedModel.name} changes model behavior; validate on a 50-prompt eval set before full traffic cutover.`
    );
  }
  if (promptCachingSavings > 0) {
    tradeOffs.push(
      `Prompt caching requires >= ${recommendedModel.minCacheTokens.toLocaleString()} static prefix tokens and consistent prompt ordering.`
    );
  } else if (workload.repeatedPrefixPct > 0 && recommendedModel.minCacheTokens > 0) {
    const prefixTokens = workload.avgInputTokens * (workload.repeatedPrefixPct / 100);
    if (prefixTokens < recommendedModel.minCacheTokens) {
      tradeOffs.push(
        `Repeated prefix (~${Math.round(prefixTokens)} tokens) is below ${recommendedModel.name}'s ${recommendedModel.minCacheTokens}-token cache minimum, so $0 caching savings were applied.`
      );
    }
  }
  if (batchPricingSavings > 0) {
    tradeOffs.push(
      `Batch API saves ${recommendedModel.batchDiscountPct}% on async traffic in exchange for up to a 24-hour completion SLA.`
    );
  }
  if (modelRoutingSavings > 0) {
    tradeOffs.push(
      `Model routing assumes ~40% of real-time prompts can be classified as low-complexity and routed to a small model.`
    );
  }

  return {
    workload,
    currentModel,
    recommendedModel,
    currentMonthlyCost: baseline.totalCost,
    currentInputCost: baseline.inputCost,
    currentOutputCost: baseline.outputCost,
    optimizedMonthlyCost,
    optimizedWithCommittedCost,
    monthlySavings: totalSavings,
    annualSavings: totalSavings * 12,
    percentageReduction,
    guaranteedMonthlySavings,
    estimatedMonthlySavings,
    hypotheticalCommittedSavings,
    levers: {
      modelDowngradeSavings: downgradeSavings,
      promptCachingSavings,
      batchPricingSavings,
      modelRoutingSavings,
      committedCapacityHypotheticalSavings: hypotheticalCommittedSavings,
    },
    recommendationReason: reason,
    tradeOffExplanation:
      tradeOffs.join(' ') || 'Current configuration already aligns tightly with cost-optimal parameters.',
    topAlternatives: getTopAlternatives(workload, currentModel, baseline.totalCost),
  };
}

export function analyzePortfolio(workloads: WorkloadInput[]): PortfolioAnalysis {
  if (workloads.length === 0) {
    throw new Error('At least one workload is required to run cost analysis.');
  }

  const results = workloads.map(analyzeWorkload);

  const totalCurrentMonthlyCost = results.reduce((acc, r) => acc + r.currentMonthlyCost, 0);
  const totalOptimizedMonthlyCost = results.reduce((acc, r) => acc + r.optimizedMonthlyCost, 0);
  const totalOptimizedWithCommittedCost = results.reduce(
    (acc, r) => acc + r.optimizedWithCommittedCost,
    0
  );
  const totalMonthlySavings = Math.max(0, totalCurrentMonthlyCost - totalOptimizedMonthlyCost);
  const totalAnnualSavings = totalMonthlySavings * 12;
  const totalPercentageReduction =
    totalCurrentMonthlyCost > 0 ? (totalMonthlySavings / totalCurrentMonthlyCost) * 100 : 0;

  const totalGuaranteedMonthlySavings = results.reduce(
    (acc, r) => acc + r.guaranteedMonthlySavings,
    0
  );
  const totalEstimatedMonthlySavings = results.reduce(
    (acc, r) => acc + r.estimatedMonthlySavings,
    0
  );
  const totalHypotheticalCommittedSavings = results.reduce(
    (acc, r) => acc + r.hypotheticalCommittedSavings,
    0
  );

  const leverTotals = results.reduce(
    (acc, r) => ({
      modelDowngradeSavings: acc.modelDowngradeSavings + r.levers.modelDowngradeSavings,
      promptCachingSavings: acc.promptCachingSavings + r.levers.promptCachingSavings,
      batchPricingSavings: acc.batchPricingSavings + r.levers.batchPricingSavings,
      modelRoutingSavings: acc.modelRoutingSavings + r.levers.modelRoutingSavings,
      committedCapacityHypotheticalSavings:
        acc.committedCapacityHypotheticalSavings +
        r.levers.committedCapacityHypotheticalSavings,
    }),
    {
      modelDowngradeSavings: 0,
      promptCachingSavings: 0,
      batchPricingSavings: 0,
      modelRoutingSavings: 0,
      committedCapacityHypotheticalSavings: 0,
    }
  );

  let businessRecommendation: PortfolioAnalysis['businessRecommendation'] = 'standard_optimization';
  if (totalMonthlySavings > 1000) {
    businessRecommendation = 'introduce_meterline';
  } else if (totalMonthlySavings < 50) {
    businessRecommendation = 'already_efficient';
  }

  return {
    workloads: results,
    totalCurrentMonthlyCost,
    totalOptimizedMonthlyCost,
    totalOptimizedWithCommittedCost,
    totalMonthlySavings,
    totalAnnualSavings,
    totalPercentageReduction,
    totalGuaranteedMonthlySavings,
    totalEstimatedMonthlySavings,
    totalHypotheticalCommittedSavings,
    leverTotals,
    businessRecommendation,
    calculatedAt: new Date().toISOString(),
  };
}
