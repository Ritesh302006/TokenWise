import { MODEL_CATALOG, getModelById } from '../data/pricingCatalog';
import {
  ExtractedWorkloadSchema,
  type ExtractedWorkload,
  type ProviderId,
  type QualityRequirement,
  type TaskType,
  type WorkloadInput,
} from '../types/tokenwise';

export interface ValidatedExtractionResult {
  extracted: ExtractedWorkload;
  draftWorkload: WorkloadInput;
  inferredFields: string[];
  missingFields: string[];
}

const DEFAULT_PROVIDER: ProviderId = 'openai';
const DEFAULT_MODEL_ID = 'openai-gpt-4.1';
const DEFAULT_TASK: TaskType = 'chat';
const DEFAULT_QUALITY: QualityRequirement = 'good_enough';

export function resolveModelMatch(
  provider: ProviderId | null | undefined,
  rawModelIdOrName: string | null | undefined
): { provider: ProviderId; modelId: string; matchedExactly: boolean } {
  if (rawModelIdOrName) {
    const exact = getModelById(rawModelIdOrName);
    if (exact) {
      return { provider: exact.provider, modelId: exact.id, matchedExactly: true };
    }
    const normalized = rawModelIdOrName.toLowerCase().replace(/[^a-z0-9]/g, '');
    const fuzzy = MODEL_CATALOG.find((m) => {
      const nameNorm = m.name.toLowerCase().replace(/[^a-z0-9]/g, '');
      const idNorm = m.id.toLowerCase().replace(/[^a-z0-9]/g, '');
      return nameNorm.includes(normalized) || normalized.includes(nameNorm) || idNorm.includes(normalized);
    });
    if (fuzzy) {
      return { provider: fuzzy.provider, modelId: fuzzy.id, matchedExactly: true };
    }
  }

  if (provider) {
    const providerDefault = MODEL_CATALOG.find((m) => m.provider === provider);
    if (providerDefault) {
      return { provider: providerDefault.provider, modelId: providerDefault.id, matchedExactly: false };
    }
  }

  return { provider: DEFAULT_PROVIDER, modelId: DEFAULT_MODEL_ID, matchedExactly: false };
}

export function validateAndNormalizeAiExtraction(
  rawPayload: unknown,
  fallbackId = 'extracted-1'
): ValidatedExtractionResult {
  const parsed = ExtractedWorkloadSchema.safeParse(rawPayload);
  if (!parsed.success) {
    throw new Error(
      `AI extraction output failed schema validation: ${parsed.error.issues
        .map((i) => `${i.path.join('.')}: ${i.message}`)
        .join('; ')}`
    );
  }

  const data = parsed.data;
  const resolved = resolveModelMatch(data.provider, data.modelId);

  const missingSet = new Set<string>(data.missingFields);
  const inferredSet = new Set<string>(data.inferredFields);

  if (!data.provider || !resolved.matchedExactly) {
    missingSet.add('modelId');
  }
  if (data.monthlyRequests === null || data.monthlyRequests === undefined) {
    missingSet.add('monthlyRequests');
  }
  if (data.avgInputTokens === null || data.avgInputTokens === undefined) {
    missingSet.add('avgInputTokens');
  }
  if (data.avgOutputTokens === null || data.avgOutputTokens === undefined) {
    missingSet.add('avgOutputTokens');
  }
  if (!data.taskType) {
    inferredSet.add('taskType');
  }
  if (!data.qualityRequirement) {
    inferredSet.add('qualityRequirement');
  }
  if (data.repeatedPrefixPct === null || data.repeatedPrefixPct === undefined) {
    inferredSet.add('repeatedPrefixPct');
  }
  if (data.batchEligiblePct === null || data.batchEligiblePct === undefined) {
    inferredSet.add('batchEligiblePct');
  }

  const draftWorkload: WorkloadInput = {
    id: fallbackId,
    name: data.name?.trim() || 'Extracted AI Workload',
    provider: resolved.provider,
    modelId: resolved.modelId,
    monthlyRequests: data.monthlyRequests ?? 10_000,
    avgInputTokens: data.avgInputTokens ?? 1_000,
    avgOutputTokens: data.avgOutputTokens ?? 300,
    taskType: data.taskType ?? DEFAULT_TASK,
    qualityRequirement: data.qualityRequirement ?? DEFAULT_QUALITY,
    repeatedPrefixPct: data.repeatedPrefixPct ?? 20,
    batchEligiblePct: data.batchEligiblePct ?? 0,
  };

  return {
    extracted: data,
    draftWorkload,
    inferredFields: Array.from(inferredSet),
    missingFields: Array.from(missingSet),
  };
}
