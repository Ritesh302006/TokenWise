import { z } from 'zod';

export type ProviderId =
  | 'openai'
  | 'anthropic'
  | 'google'
  | 'mistral'
  | 'deepseek'
  | 'groq';

export type ModelTier = 'frontier' | 'mid_tier' | 'small';

export type TaskType =
  | 'chat'
  | 'classification_extraction'
  | 'summarization'
  | 'code_generation'
  | 'rag_qa'
  | 'agentic_multistep';

export type QualityRequirement =
  | 'must_stay_frontier'
  | 'good_enough'
  | 'cheapest_that_works';

export interface ModelPricing {
  id: string;
  provider: ProviderId;
  providerName: string;
  name: string;
  tier: ModelTier;
  contextWindow: number;
  inputPer1M: number;
  outputPer1M: number;
  supportsPromptCaching: boolean;
  cacheReadPer1M: number;
  cacheWritePer1M: number;
  minCacheTokens: number;
  supportsBatch: boolean;
  batchDiscountPct: number;
  officialPricingUrl: string;
  verifiedAt: string;
  benchmarkSummary: string;
  recommendedTasks: TaskType[];
  notes: string;
}

export const WorkloadInputSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1, 'Workload name is required').max(120),
  provider: z.enum(['openai', 'anthropic', 'google', 'mistral', 'deepseek', 'groq']),
  modelId: z.string().min(1, 'Model selection is required'),
  monthlyRequests: z.number().min(0, 'Monthly requests cannot be negative').max(10_000_000_000),
  avgInputTokens: z.number().min(1, 'Average input tokens must be at least 1').max(2_000_000),
  avgOutputTokens: z.number().min(1, 'Average output tokens must be at least 1').max(500_000),
  taskType: z.enum([
    'chat',
    'classification_extraction',
    'summarization',
    'code_generation',
    'rag_qa',
    'agentic_multistep',
  ]),
  qualityRequirement: z.enum([
    'must_stay_frontier',
    'good_enough',
    'cheapest_that_works',
  ]),
  repeatedPrefixPct: z.number().min(0).max(100),
  batchEligiblePct: z.number().min(0).max(100),
});

export type WorkloadInput = z.infer<typeof WorkloadInputSchema>;

export interface ModelAlternative {
  model: ModelPricing;
  monthlyCost: number;
  monthlySavings: number;
  savingsPct: number;
  tradeOffExplanation: string;
}

export interface LeverBreakdown {
  modelDowngradeSavings: number;
  promptCachingSavings: number;
  batchPricingSavings: number;
  modelRoutingSavings: number;
  committedCapacityHypotheticalSavings: number;
}

export interface WorkloadAnalysis {
  workload: WorkloadInput;
  currentModel: ModelPricing;
  recommendedModel: ModelPricing;
  currentMonthlyCost: number;
  currentInputCost: number;
  currentOutputCost: number;
  optimizedMonthlyCost: number;
  optimizedWithCommittedCost: number;
  monthlySavings: number;
  annualSavings: number;
  percentageReduction: number;
  guaranteedMonthlySavings: number;
  estimatedMonthlySavings: number;
  hypotheticalCommittedSavings: number;
  levers: LeverBreakdown;
  recommendationReason: string;
  tradeOffExplanation: string;
  topAlternatives: ModelAlternative[];
}

export interface PortfolioAnalysis {
  workloads: WorkloadAnalysis[];
  totalCurrentMonthlyCost: number;
  totalOptimizedMonthlyCost: number;
  totalOptimizedWithCommittedCost: number;
  totalMonthlySavings: number;
  totalAnnualSavings: number;
  totalPercentageReduction: number;
  totalGuaranteedMonthlySavings: number;
  totalEstimatedMonthlySavings: number;
  totalHypotheticalCommittedSavings: number;
  leverTotals: LeverBreakdown;
  businessRecommendation: 'introduce_meterline' | 'standard_optimization' | 'already_efficient';
  calculatedAt: string;
}

export const ExtractedWorkloadSchema = z.object({
  name: z.string().min(1).max(120).optional(),
  provider: z.enum(['openai', 'anthropic', 'google', 'mistral', 'deepseek', 'groq']).nullable(),
  modelId: z.string().nullable(),
  monthlyRequests: z.number().min(0).nullable(),
  avgInputTokens: z.number().min(1).nullable(),
  avgOutputTokens: z.number().min(1).nullable(),
  taskType: z
    .enum([
      'chat',
      'classification_extraction',
      'summarization',
      'code_generation',
      'rag_qa',
      'agentic_multistep',
    ])
    .nullable(),
  qualityRequirement: z
    .enum(['must_stay_frontier', 'good_enough', 'cheapest_that_works'])
    .nullable(),
  repeatedPrefixPct: z.number().min(0).max(100).nullable(),
  batchEligiblePct: z.number().min(0).max(100).nullable(),
  inferredFields: z.array(z.string()).default([]),
  missingFields: z.array(z.string()).default([]),
  confidenceNotes: z.string().optional(),
});

export type ExtractedWorkload = z.infer<typeof ExtractedWorkloadSchema>;

export const LeadCaptureSchema = z.object({
  email: z.string().email('Please enter a valid work or personal email address').max(160),
  companyName: z.string().max(120).optional().or(z.literal('')),
  jobRole: z.string().max(100).optional().or(z.literal('')),
  monthlySpendBand: z
    .enum(['under_500', '500_to_2000', '2000_to_10000', '10000_plus', ''])
    .optional(),
  subscribePriceAlerts: z.boolean().optional(),
});

export type LeadCaptureInput = z.infer<typeof LeadCaptureSchema>;

export interface SavedReportPublic {
  id: string;
  createdAt: string;
  analysis: PortfolioAnalysis;
}
