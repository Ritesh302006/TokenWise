import { MODEL_CATALOG } from '../data/pricingCatalog.ts';
import type {
  ProviderId,
  QualityRequirement,
  TaskType,
} from '../types/tokenwise.ts';
import {
  validateAndNormalizeAiExtraction,
  type ValidatedExtractionResult,
} from './aiExtractionSchema.ts';

function parseScaledNumber(rawNum: string, suffix?: string): number {
  const cleaned = Number(rawNum.replaceAll(',', ''));
  if (!Number.isFinite(cleaned)) return 0;
  const s = (suffix || '').toLowerCase();
  if (s === 'k') return Math.round(cleaned * 1_000);
  if (s === 'm') return Math.round(cleaned * 1_000_000);
  if (s === 'b') return Math.round(cleaned * 1_000_000_000);
  return Math.round(cleaned);
}

function detectModel(text: string): { provider: ProviderId | null; modelId: string | null } {
  const lower = text.toLowerCase();

  // Direct catalog model name / alias matching (longest/most specific names first)
  const ordered = [...MODEL_CATALOG].sort((a, b) => b.name.length - a.name.length);
  for (const model of ordered) {
    const nameLower = model.name.toLowerCase();
    const idClean = model.id.toLowerCase();
    if (lower.includes(nameLower) || lower.includes(idClean)) {
      return { provider: model.provider, modelId: model.id };
    }
  }

  // Common shorthand aliases
  const aliases: Array<{ pattern: RegExp; provider: ProviderId; modelId: string }> = [
    { pattern: /\bgpt[-\s]?4\.?1\s*mini\b/i, provider: 'openai', modelId: 'openai-gpt-4.1-mini' },
    { pattern: /\bgpt[-\s]?4o\s*mini\b/i, provider: 'openai', modelId: 'openai-gpt-4o-mini' },
    { pattern: /\bgpt[-\s]?4\.?1\b/i, provider: 'openai', modelId: 'openai-gpt-4.1' },
    { pattern: /\bo3[-\s]?mini\b/i, provider: 'openai', modelId: 'openai-o3-mini' },
    { pattern: /\bopus\b/i, provider: 'anthropic', modelId: 'anthropic-claude-opus' },
    { pattern: /\bsonnet\s*3\.?7\b/i, provider: 'anthropic', modelId: 'anthropic-claude-sonnet-mid' },
    { pattern: /\bsonnet\b/i, provider: 'anthropic', modelId: 'anthropic-claude-sonnet' },
    { pattern: /\bhaiku\b/i, provider: 'anthropic', modelId: 'anthropic-claude-haiku' },
    { pattern: /\bflash[-\s]?lite\b/i, provider: 'google', modelId: 'google-gemini-flash-lite' },
    { pattern: /\bgemini.*flash\b/i, provider: 'google', modelId: 'google-gemini-flash' },
    { pattern: /\bgemini.*pro\b/i, provider: 'google', modelId: 'google-gemini-pro' },
    { pattern: /\bmistral\s*large\b/i, provider: 'mistral', modelId: 'mistral-large' },
    { pattern: /\bmistral\s*medium\b/i, provider: 'mistral', modelId: 'mistral-medium' },
    { pattern: /\bmistral\s*small\b/i, provider: 'mistral', modelId: 'mistral-small' },
    { pattern: /\bministral\b/i, provider: 'mistral', modelId: 'mistral-ministral-8b' },
    { pattern: /\bdeepseek.*pro\b/i, provider: 'deepseek', modelId: 'deepseek-v4-pro' },
    { pattern: /\bdeepseek.*lite\b/i, provider: 'deepseek', modelId: 'deepseek-v3-lite' },
    { pattern: /\bdeepseek\b/i, provider: 'deepseek', modelId: 'deepseek-v4-flash' },
    { pattern: /\bqwen\b/i, provider: 'groq', modelId: 'groq-qwen-27b' },
    { pattern: /\bgpt[-\s]?oss[-\s]?20b\b/i, provider: 'groq', modelId: 'groq-gpt-oss-20b' },
    { pattern: /\bgpt[-\s]?oss[-\s]?120b\b/i, provider: 'groq', modelId: 'groq-gpt-oss-120b' },
  ];

  for (const item of aliases) {
    if (item.pattern.test(lower)) {
      return { provider: item.provider, modelId: item.modelId };
    }
  }

  // Provider-only mention
  if (/\bopenai\b|\bgpt\b/i.test(lower)) return { provider: 'openai', modelId: null };
  if (/\banthropic\b|\bclaude\b/i.test(lower)) return { provider: 'anthropic', modelId: null };
  if (/\bgemini\b|\bgoogle\b/i.test(lower)) return { provider: 'google', modelId: null };
  if (/\bmistral\b/i.test(lower)) return { provider: 'mistral', modelId: null };
  if (/\bdeepseek\b/i.test(lower)) return { provider: 'deepseek', modelId: null };
  if (/\bgroq\b/i.test(lower)) return { provider: 'groq', modelId: null };

  return { provider: null, modelId: null };
}

function detectTaskType(text: string): { taskType: TaskType | null; inferred: boolean } {
  const lower = text.toLowerCase();
  if (/\b(agent|agentic|multi-step|workflow|autonomous|tool use)\b/.test(lower)) {
    return { taskType: 'agentic_multistep', inferred: false };
  }
  if (/\b(code|coding|pull request|pr review|copilot|refactor|programming)\b/.test(lower)) {
    return { taskType: 'code_generation', inferred: false };
  }
  if (/\b(extract|extraction|classif|categoriz|tagging|parsing|json)\b/.test(lower)) {
    return { taskType: 'classification_extraction', inferred: false };
  }
  if (/\b(summariz|summary|digest|tldr|condense)\b/.test(lower)) {
    return { taskType: 'summarization', inferred: false };
  }
  if (/\b(rag|retrieval|q&a|qa|knowledge base|docs search)\b/.test(lower)) {
    return { taskType: 'rag_qa', inferred: false };
  }
  if (/\b(chat|chatbot|support|assistant|conversation|ticket)\b/.test(lower)) {
    return { taskType: 'chat', inferred: false };
  }
  return { taskType: null, inferred: true };
}

function detectQualityRequirement(text: string): {
  quality: QualityRequirement | null;
  inferred: boolean;
} {
  const lower = text.toLowerCase();
  if (/\b(frontier|highest quality|flagship only|no compromise|best accuracy)\b/.test(lower)) {
    return { quality: 'must_stay_frontier', inferred: false };
  }
  if (/\b(cheapest|lowest cost|minimum cost|budget|as cheap as possible)\b/.test(lower)) {
    return { quality: 'cheapest_that_works', inferred: false };
  }
  if (/\b(good enough|balanced|comparable quality)\b/.test(lower)) {
    return { quality: 'good_enough', inferred: false };
  }
  return { quality: null, inferred: true };
}

function inferWorkloadName(text: string, taskType: TaskType | null): string {
  const lower = text.toLowerCase();
  if (lower.includes('customer support')) return 'Customer Support Chatbot';
  if (lower.includes('code review')) return 'Code Review Assistant';
  if (lower.includes('invoice') || lower.includes('contract')) return 'Document Extraction Pipeline';
  if (lower.includes('rag')) return 'RAG Knowledge Assistant';
  const labels: Record<TaskType, string> = {
    chat: 'Conversational Chat Workload',
    classification_extraction: 'Classification & Extraction',
    summarization: 'Summarization Pipeline',
    code_generation: 'Code Generation Workload',
    rag_qa: 'RAG Q&A Workload',
    agentic_multistep: 'Agentic Multi-step Workflow',
  };
  return taskType ? labels[taskType] : 'Extracted AI Workload';
}

export function extractWorkloadLocally(
  description: string,
  fallbackId = `workload-${Date.now()}`
): ValidatedExtractionResult {
  const text = description.trim();
  const { provider, modelId } = detectModel(text);

  // Requests per month (supports daily conversion too)
  let monthlyRequests: number | null = null;
  const dailyMatch = text.match(
    /([\d,.]+)\s*([kmb])?\s*(?:[a-z-]+\s+){0,2}(?:requests?|calls?|runs?|messages?|jobs?|reviews?|queries?|prompts?|tasks?)\s*(?:per|\/|a)\s*day/i
  );
  const monthlyMatch = text.match(
    /([\d,.]+)\s*([kmb])?\s*(?:monthly\s+)?(?:[a-z-]+\s+){0,3}(?:requests?|calls?|runs?|messages?|tickets?|jobs?|reviews?|queries?|prompts?|documents?|invoices?|tasks?)(?:\s*(?:per|\/|a)\s*month)?/i
  );
  if (dailyMatch) {
    monthlyRequests = parseScaledNumber(dailyMatch[1], dailyMatch[2]) * 30;
  } else if (monthlyMatch) {
    monthlyRequests = parseScaledNumber(monthlyMatch[1], monthlyMatch[2]);
  }

  // Input tokens
  let avgInputTokens: number | null = null;
  const inputMatch = text.match(
    /([\d,.]+)\s*([kmb])?\s*(?:input|prompt)\s*tokens?/i
  );
  if (inputMatch) {
    avgInputTokens = parseScaledNumber(inputMatch[1], inputMatch[2]);
  }

  // Output tokens
  let avgOutputTokens: number | null = null;
  const outputMatch = text.match(
    /([\d,.]+)\s*([kmb])?\s*(?:output|completion|response)\s*tokens?/i
  );
  if (outputMatch) {
    avgOutputTokens = parseScaledNumber(outputMatch[1], outputMatch[2]);
  }

  // Repeated prefix %
  let repeatedPrefixPct: number | null = null;
  const prefixMatch = text.match(/(\d{1,3})\s*%\s*(?:repeated|cached|prefix|system prompt)/i);
  if (prefixMatch) {
    repeatedPrefixPct = Math.min(100, Math.max(0, Number(prefixMatch[1])));
  }

  // Batch eligible %
  let batchEligiblePct: number | null = null;
  const batchMatch = text.match(/(\d{1,3})\s*%\s*(?:batch|async|overnight|offline)/i);
  if (batchMatch) {
    batchEligiblePct = Math.min(100, Math.max(0, Number(batchMatch[1])));
  } else if (/\b(overnight|nightly|async|batch job)\b/i.test(text)) {
    batchEligiblePct = 100;
  }

  const { taskType, inferred: taskInferred } = detectTaskType(text);
  const { quality, inferred: qualityInferred } = detectQualityRequirement(text);

  const inferredFields: string[] = [];
  const missingFields: string[] = [];

  if (!modelId) missingFields.push('modelId');
  if (monthlyRequests === null) missingFields.push('monthlyRequests');
  if (avgInputTokens === null) missingFields.push('avgInputTokens');
  if (avgOutputTokens === null) missingFields.push('avgOutputTokens');

  if (taskInferred) inferredFields.push('taskType');
  if (qualityInferred) inferredFields.push('qualityRequirement');
  if (repeatedPrefixPct === null) inferredFields.push('repeatedPrefixPct');
  if (batchEligiblePct === null) inferredFields.push('batchEligiblePct');

  return validateAndNormalizeAiExtraction(
    {
      name: inferWorkloadName(text, taskType),
      provider,
      modelId,
      monthlyRequests,
      avgInputTokens,
      avgOutputTokens,
      taskType,
      qualityRequirement: quality,
      repeatedPrefixPct,
      batchEligiblePct,
      inferredFields,
      missingFields,
      confidenceNotes: 'Parsed deterministically on local server with zero external API calls.',
    },
    fallbackId
  );
}
