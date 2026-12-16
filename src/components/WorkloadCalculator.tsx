import { AlertCircle, ArrowRight, Check, Copy, Plus, Sparkles, Trash2 } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import {
  MODEL_CATALOG,
  PROVIDER_META,
  getModelById,
  getModelsByProvider,
} from '../data/pricingCatalog';
import { calculateBaselineCost } from '../lib/costEngine';
import {
  WorkloadInputSchema,
  type ProviderId,
  type QualityRequirement,
  type TaskType,
  type WorkloadInput,
} from '../types/tokenwise';
import { AnimatedNumber } from './AnimatedNumber';
import { MagneticButton } from './MotionPrimitives';

const EXAMPLE_PROMPT =
  'I run a customer support chatbot using GPT-4.1. It receives 40,000 requests per month, with around 2,000 input tokens and 500 output tokens per request.';

const QUICK_PROMPTS: Array<{ label: string; prompt: string }> = [
  {
    label: 'Support Chatbot',
    prompt: EXAMPLE_PROMPT,
  },
  {
    label: 'Batch Extraction',
    prompt:
      'We process 150,000 invoice extraction jobs per month using Claude Sonnet 4.5, averaging 3,200 input tokens and 350 output tokens with 80% batch eligible and 45% repeated prompt prefix.',
  },
  {
    label: 'Code Copilot',
    prompt:
      'Our AI coding assistant uses Claude Opus 4.5 for 30,000 PR reviews per month at 5,500 input tokens and 900 output tokens, and quality must stay frontier.',
  },
];

const TASK_OPTIONS: Array<{ value: TaskType; label: string }> = [
  { value: 'chat', label: 'Chat' },
  { value: 'classification_extraction', label: 'Classification / Extraction' },
  { value: 'summarization', label: 'Summarization' },
  { value: 'code_generation', label: 'Code Generation' },
  { value: 'rag_qa', label: 'RAG / Q&A' },
  { value: 'agentic_multistep', label: 'Agentic / Multi-step' },
];

const QUALITY_OPTIONS: Array<{ value: QualityRequirement; label: string; hint: string }> = [
  {
    value: 'must_stay_frontier',
    label: 'Must stay frontier',
    hint: 'Restricts alternatives strictly to flagship models.',
  },
  {
    value: 'good_enough',
    label: 'Good enough is fine',
    hint: 'Allows balanced mid-tier and flagship models.',
  },
  {
    value: 'cheapest_that_works',
    label: 'Cheapest that works',
    hint: 'Includes compact, small-tier models for maximum savings.',
  },
];

const EASE_OUT_EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1];

interface ExtractionPreview {
  draft: WorkloadInput;
  inferredFields: string[];
  missingFields: string[];
  confidenceNotes?: string;
}

interface WorkloadCalculatorProps {
  workloads: WorkloadInput[];
  onChangeWorkloads: (next: WorkloadInput[]) => void;
  onRunAnalysis: (validated: WorkloadInput[]) => void;
  onLoadDemoPortfolio: () => void;
}

export function createBlankWorkload(index: number): WorkloadInput {
  return {
    id: `workload-${Date.now()}-${index}`,
    name: `AI Workload #${index}`,
    provider: 'openai',
    modelId: 'openai-gpt-4.1',
    monthlyRequests: 25_000,
    avgInputTokens: 1_500,
    avgOutputTokens: 400,
    taskType: 'chat',
    qualityRequirement: 'good_enough',
    repeatedPrefixPct: 30,
    batchEligiblePct: 0,
  };
}

export function WorkloadCalculator({
  workloads,
  onChangeWorkloads,
  onRunAnalysis,
  onLoadDemoPortfolio,
}: WorkloadCalculatorProps) {
  const [nlDescription, setNlDescription] = useState('');
  const [isExtracting, setIsExtracting] = useState(false);
  const [extractError, setExtractError] = useState<string | null>(null);
  const [extractionPreview, setExtractionPreview] = useState<ExtractionPreview | null>(null);
  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({});

  const handleExtract = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = nlDescription.trim();
    if (trimmed.length < 10) {
      setExtractError('Please enter at least 10 characters describing your AI workload.');
      return;
    }

    setIsExtracting(true);
    setExtractError(null);
    setExtractionPreview(null);

    try {
      const response = await fetch('/api/extract', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ description: trimmed }),
      });

      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload?.error || 'Could not extract workload from description.');
      }

      setExtractionPreview({
        draft: payload.draftWorkload,
        inferredFields: payload.inferredFields || [],
        missingFields: payload.missingFields || [],
        confidenceNotes: payload.extracted?.confidenceNotes,
      });
    } catch (err) {
      setExtractError(
        err instanceof Error
          ? err.message
          : 'Automatic extraction failed. Please add or edit your workload manually below.'
      );
    } finally {
      setIsExtracting(false);
    }
  };

  const handleConfirmExtraction = () => {
    if (!extractionPreview) return;
    const parsed = WorkloadInputSchema.safeParse(extractionPreview.draft);
    if (!parsed.success) {
      setExtractError(parsed.error.issues[0]?.message || 'Please check the extracted numbers.');
      return;
    }
    onChangeWorkloads([...workloads, parsed.data]);
    setExtractionPreview(null);
    setNlDescription('');
  };

  const updateWorkloadField = <K extends keyof WorkloadInput>(
    id: string,
    field: K,
    value: WorkloadInput[K]
  ) => {
    const next = workloads.map((w) => {
      if (w.id !== id) return w;
      if (field === 'provider') {
        const providerModels = getModelsByProvider(value as ProviderId);
        return {
          ...w,
          provider: value as ProviderId,
          modelId: providerModels[0]?.id || w.modelId,
        };
      }
      return { ...w, [field]: value };
    });
    onChangeWorkloads(next);
    if (validationErrors[id]) {
      const copy = { ...validationErrors };
      delete copy[id];
      setValidationErrors(copy);
    }
  };

  const handleAddRow = () => {
    onChangeWorkloads([...workloads, createBlankWorkload(workloads.length + 1)]);
  };

  const handleDuplicateRow = (row: WorkloadInput) => {
    onChangeWorkloads([
      ...workloads,
      {
        ...row,
        id: `workload-${Date.now()}-copy`,
        name: `${row.name} (Copy)`,
      },
    ]);
  };

  const handleDeleteRow = (id: string) => {
    if (workloads.length <= 1) return;
    onChangeWorkloads(workloads.filter((w) => w.id !== id));
  };

  const handleCalculateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    const validList: WorkloadInput[] = [];

    for (const item of workloads) {
      const res = WorkloadInputSchema.safeParse(item);
      if (!res.success) {
        errs[item.id] = res.error.issues.map((i) => i.message).join(' · ');
      } else {
        validList.push(res.data);
      }
    }

    if (Object.keys(errs).length > 0) {
      setValidationErrors(errs);
      return;
    }

    setValidationErrors({});
    onRunAnalysis(validList);
  };

  const totalLiveBaseline = workloads.reduce((acc, w) => {
    const model = getModelById(w.modelId);
    if (!model) return acc;
    const cost = calculateBaselineCost(
      {
        monthlyRequests: Math.max(0, Number(w.monthlyRequests) || 0),
        avgInputTokens: Math.max(0, Number(w.avgInputTokens) || 0),
        avgOutputTokens: Math.max(0, Number(w.avgOutputTokens) || 0),
      },
      model
    );
    return acc + cost.totalCost;
  }, 0);

  return (
    <section id="calculator" className="scroll-mt-20 border-b border-slate-200 bg-white py-16 sm:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold tracking-wide text-indigo-700">
              Interactive Workload Calculator
            </p>
            <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">
              Model your AI API workloads
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              Describe a workload in plain English, or configure every line directly. Your entries
              persist automatically across reloads.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="text-right pr-2 hidden sm:block">
              <p className="text-xs text-slate-500">Live Portfolio Baseline</p>
              <p className="font-mono text-sm font-bold text-slate-950 tabular-nums">
                <AnimatedNumber
                  value={totalLiveBaseline}
                  formatter={(v) =>
                    `$${v.toLocaleString('en-US', { maximumFractionDigits: 2 })}/mo`
                  }
                />
              </p>
            </div>
            <button
              type="button"
              onClick={onLoadDemoPortfolio}
              className="rounded-lg border border-indigo-200 bg-indigo-50/70 px-3.5 py-2 text-xs font-semibold text-indigo-900 hover:bg-indigo-100/80 active:scale-[0.98] transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              Load 3-Workload Sample
            </button>
          </div>
        </div>

        {/* Natural Language Intake */}
        <div className="mt-8 rounded-xl border border-slate-200 bg-slate-50/80 p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-bold text-slate-950">
                Natural-Language Workload Intake
              </h3>
              <p className="mt-0.5 text-xs text-slate-600">
                Parsed deterministically on-device with Zod schema validation — no external APIs
                required.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setNlDescription(EXAMPLE_PROMPT)}
                className="text-xs font-semibold text-indigo-700 hover:text-indigo-900 underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Insert example description
              </button>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-slate-500 mr-1">Quick presets:</span>
            {QUICK_PROMPTS.map((qp) => (
              <button
                key={qp.label}
                type="button"
                onClick={() => setNlDescription(qp.prompt)}
                className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-indigo-300 hover:text-indigo-800 active:scale-[0.98] transition-all whitespace-nowrap shrink-0 cursor-pointer"
              >
                {qp.label}
              </button>
            ))}
          </div>

          <form onSubmit={handleExtract} className="mt-3.5 space-y-3">
            <div>
              <label htmlFor="nl-workload-input" className="sr-only">
                Describe your AI workload in plain English
              </label>
              <textarea
                id="nl-workload-input"
                rows={3}
                maxLength={1500}
                value={nlDescription}
                onChange={(e) => setNlDescription(e.target.value)}
                placeholder={EXAMPLE_PROMPT}
                className="w-full rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/20 transition-shadow"
              />
              <div className="mt-1.5 flex items-center justify-between text-xs text-slate-500">
                <span>Include model name, monthly request count, and typical input/output tokens.</span>
                <span className="font-mono tabular-nums">{nlDescription.length}/1500</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="submit"
                disabled={isExtracting}
                className="inline-flex items-center gap-2 rounded-lg bg-slate-950 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 active:scale-[0.98] disabled:opacity-60 transition-all whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5 text-indigo-300" aria-hidden="true" />
                {isExtracting ? 'Extracting parameters...' : 'Extract Workload'}
              </button>
            </div>
          </form>

          <AnimatePresence>
            {extractError && (
              <motion.div
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.18, ease: EASE_OUT_EXPO }}
                role="alert"
                className="mt-4 flex flex-col gap-2 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
                  <div>
                    <p className="font-semibold">Automatic extraction unavailable</p>
                    <p className="text-xs text-amber-900 mt-0.5">{extractError}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setExtractError(null);
                    handleAddRow();
                  }}
                  className="rounded-lg border border-amber-400 bg-white px-3 py-1.5 text-xs font-semibold text-amber-950 hover:bg-amber-100 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Add Manual Workload Instead
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          <AnimatePresence>
            {extractionPreview && (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
                className="mt-5 rounded-xl border border-indigo-200 bg-white p-5 shadow-sm"
              >
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-3">
                  <div>
                    <h4 className="font-display text-sm font-bold text-slate-950">
                      Review Extracted Workload Before Adding
                    </h4>
                    <p className="mt-1 text-xs text-slate-600">
                      {extractionPreview.missingFields.length > 0 && (
                        <span className="font-medium text-amber-700">
                          Missing in prompt (defaults applied):{' '}
                          {extractionPreview.missingFields.join(', ')}.{' '}
                        </span>
                      )}
                      {extractionPreview.inferredFields.length > 0 && (
                        <span className="text-slate-600">
                          Inferred from context: {extractionPreview.inferredFields.join(', ')}.
                        </span>
                      )}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setExtractionPreview(null)}
                    className="text-xs font-medium text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    Dismiss
                  </button>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700" htmlFor="ext-name">
                      Workload Name
                    </label>
                    <input
                      id="ext-name"
                      type="text"
                      value={extractionPreview.draft.name}
                      onChange={(e) =>
                        setExtractionPreview({
                          ...extractionPreview,
                          draft: { ...extractionPreview.draft, name: e.target.value },
                        })
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700" htmlFor="ext-model">
                      Provider &amp; Model
                    </label>
                    <select
                      id="ext-model"
                      value={extractionPreview.draft.modelId}
                      onChange={(e) => {
                        const found = MODEL_CATALOG.find((m) => m.id === e.target.value);
                        if (!found) return;
                        setExtractionPreview({
                          ...extractionPreview,
                          draft: {
                            ...extractionPreview.draft,
                            provider: found.provider,
                            modelId: found.id,
                          },
                        });
                      }}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:border-indigo-600 focus:outline-none"
                    >
                      {MODEL_CATALOG.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.providerName} — {m.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700" htmlFor="ext-reqs">
                      Monthly Requests
                    </label>
                    <input
                      id="ext-reqs"
                      type="number"
                      min={0}
                      value={extractionPreview.draft.monthlyRequests}
                      onChange={(e) =>
                        setExtractionPreview({
                          ...extractionPreview,
                          draft: {
                            ...extractionPreview.draft,
                            monthlyRequests: Number(e.target.value) || 0,
                          },
                        })
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums focus:border-indigo-600 focus:outline-none"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-xs font-medium text-slate-700" htmlFor="ext-in">
                        Input Tokens
                      </label>
                      <input
                        id="ext-in"
                        type="number"
                        min={1}
                        value={extractionPreview.draft.avgInputTokens}
                        onChange={(e) =>
                          setExtractionPreview({
                            ...extractionPreview,
                            draft: {
                              ...extractionPreview.draft,
                              avgInputTokens: Number(e.target.value) || 1,
                            },
                          })
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums focus:border-indigo-600 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700" htmlFor="ext-out">
                        Output Tokens
                      </label>
                      <input
                        id="ext-out"
                        type="number"
                        min={1}
                        value={extractionPreview.draft.avgOutputTokens}
                        onChange={(e) =>
                          setExtractionPreview({
                            ...extractionPreview,
                            draft: {
                              ...extractionPreview.draft,
                              avgOutputTokens: Number(e.target.value) || 1,
                            },
                          })
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums focus:border-indigo-600 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex justify-end">
                  <button
                    type="button"
                    onClick={handleConfirmExtraction}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 active:scale-[0.98] transition-all cursor-pointer"
                  >
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    Confirm &amp; Add Workload
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Multi-Line Manual / Editable Workloads Form */}
        <form onSubmit={handleCalculateSubmit} className="mt-8 space-y-5">
          <AnimatePresence initial={false}>
            {workloads.map((row, idx) => {
              const providerModels = getModelsByProvider(row.provider);
              const currentModel = getModelById(row.modelId);
              const liveCost = currentModel
                ? calculateBaselineCost(
                    {
                      monthlyRequests: Math.max(0, Number(row.monthlyRequests) || 0),
                      avgInputTokens: Math.max(0, Number(row.avgInputTokens) || 0),
                      avgOutputTokens: Math.max(0, Number(row.avgOutputTokens) || 0),
                    },
                    currentModel
                  ).totalCost
                : 0;
              const rowError = validationErrors[row.id];

              return (
                <motion.div
                  key={row.id}
                  layout
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
                  data-testid="workload-row"
                  className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 transition-colors hover:border-slate-300"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                    <div className="flex items-center gap-3 flex-1 min-w-[220px]">
                      <span className="text-xs font-mono font-semibold text-indigo-600 tabular-nums">
                        0{idx + 1}.
                      </span>
                      <div className="flex-1 max-w-sm">
                        <label htmlFor={`name-${row.id}`} className="sr-only">
                          Workload Name {idx + 1}
                        </label>
                        <input
                          id={`name-${row.id}`}
                          type="text"
                          required
                          value={row.name}
                          onChange={(e) => updateWorkloadField(row.id, 'name', e.target.value)}
                          placeholder="e.g., Customer Support Chatbot"
                          className="w-full rounded-lg border border-slate-200 px-3 py-1.5 font-display text-sm font-semibold text-slate-950 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/15"
                        />
                      </div>
                      <span className="hidden md:inline-block text-xs font-mono text-slate-500 tabular-nums">
                        ${liveCost.toLocaleString('en-US', { maximumFractionDigits: 2 })}/mo baseline
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleDuplicateRow(row)}
                        aria-label={`Duplicate ${row.name}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900 active:scale-[0.97] transition-all cursor-pointer"
                      >
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        Duplicate
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteRow(row.id)}
                        disabled={workloads.length <= 1}
                        aria-label={`Delete ${row.name}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 disabled:opacity-40 active:scale-[0.97] transition-all cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Delete
                      </button>
                    </div>
                  </div>

                  {rowError && (
                    <p role="alert" className="mt-3 text-xs font-medium text-rose-700">
                      {rowError}
                    </p>
                  )}

                  <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <div>
                      <label
                        htmlFor={`provider-${row.id}`}
                        className="block text-xs font-medium text-slate-700"
                      >
                        Provider
                      </label>
                      <select
                        id={`provider-${row.id}`}
                        value={row.provider}
                        onChange={(e) =>
                          updateWorkloadField(row.id, 'provider', e.target.value as ProviderId)
                        }
                        className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/15"
                      >
                        {(Object.keys(PROVIDER_META) as ProviderId[]).map((pid) => (
                          <option key={pid} value={pid}>
                            {PROVIDER_META[pid].name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor={`model-${row.id}`}
                        className="block text-xs font-medium text-slate-700"
                      >
                        Current Model
                      </label>
                      <select
                        id={`model-${row.id}`}
                        value={row.modelId}
                        onChange={(e) => updateWorkloadField(row.id, 'modelId', e.target.value)}
                        className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/15"
                      >
                        {providerModels.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name} (${m.inputPer1M}/${m.outputPer1M} per 1M)
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor={`task-${row.id}`}
                        className="block text-xs font-medium text-slate-700"
                      >
                        Task Type
                      </label>
                      <select
                        id={`task-${row.id}`}
                        value={row.taskType}
                        onChange={(e) =>
                          updateWorkloadField(row.id, 'taskType', e.target.value as TaskType)
                        }
                        className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/15"
                      >
                        {TASK_OPTIONS.map((t) => (
                          <option key={t.value} value={t.value}>
                            {t.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor={`quality-${row.id}`}
                        className="block text-xs font-medium text-slate-700"
                      >
                        Quality Requirement
                      </label>
                      <select
                        id={`quality-${row.id}`}
                        value={row.qualityRequirement}
                        onChange={(e) =>
                          updateWorkloadField(
                            row.id,
                            'qualityRequirement',
                            e.target.value as QualityRequirement
                          )
                        }
                        className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/15"
                      >
                        {QUALITY_OPTIONS.map((q) => (
                          <option key={q.value} value={q.value}>
                            {q.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor={`requests-${row.id}`}
                        className="block text-xs font-medium text-slate-700"
                      >
                        Monthly API Requests
                      </label>
                      <input
                        id={`requests-${row.id}`}
                        type="number"
                        min={0}
                        required
                        value={row.monthlyRequests}
                        onChange={(e) =>
                          updateWorkloadField(row.id, 'monthlyRequests', Number(e.target.value))
                        }
                        className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums text-slate-900 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/15"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor={`input-tokens-${row.id}`}
                        className="block text-xs font-medium text-slate-700"
                      >
                        Avg Input Tokens / Request
                      </label>
                      <input
                        id={`input-tokens-${row.id}`}
                        type="number"
                        min={1}
                        required
                        value={row.avgInputTokens}
                        onChange={(e) =>
                          updateWorkloadField(row.id, 'avgInputTokens', Number(e.target.value))
                        }
                        className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums text-slate-900 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/15"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor={`output-tokens-${row.id}`}
                        className="block text-xs font-medium text-slate-700"
                      >
                        Avg Output Tokens / Request
                      </label>
                      <input
                        id={`output-tokens-${row.id}`}
                        type="number"
                        min={1}
                        required
                        value={row.avgOutputTokens}
                        onChange={(e) =>
                          updateWorkloadField(row.id, 'avgOutputTokens', Number(e.target.value))
                        }
                        className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums text-slate-900 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/15"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor={`prefix-${row.id}`}
                          className="block text-xs font-medium text-slate-700"
                          title="Share of input tokens that stay identical across requests (system prompt, tool defs, RAG docs)"
                        >
                          Cached Prefix %
                        </label>
                        <input
                          id={`prefix-${row.id}`}
                          type="number"
                          min={0}
                          max={100}
                          value={row.repeatedPrefixPct}
                          onChange={(e) =>
                            updateWorkloadField(
                              row.id,
                              'repeatedPrefixPct',
                              Math.min(100, Math.max(0, Number(e.target.value) || 0))
                            )
                          }
                          className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-mono tabular-nums text-slate-900 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/15"
                        />
                        <input
                          type="range"
                          min={0}
                          max={100}
                          step={5}
                          aria-label={`Cached Prefix % slider for ${row.name}`}
                          value={row.repeatedPrefixPct}
                          onChange={(e) =>
                            updateWorkloadField(row.id, 'repeatedPrefixPct', Number(e.target.value))
                          }
                          className="mt-1.5 w-full accent-indigo-600 cursor-pointer"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor={`batch-${row.id}`}
                          className="block text-xs font-medium text-slate-700"
                          title="Share of requests that can tolerate up to a 24h async Batch API window"
                        >
                          Batch Eligible %
                        </label>
                        <input
                          id={`batch-${row.id}`}
                          type="number"
                          min={0}
                          max={100}
                          value={row.batchEligiblePct}
                          onChange={(e) =>
                            updateWorkloadField(
                              row.id,
                              'batchEligiblePct',
                              Math.min(100, Math.max(0, Number(e.target.value) || 0))
                            )
                          }
                          className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-mono tabular-nums text-slate-900 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/15"
                        />
                        <input
                          type="range"
                          min={0}
                          max={100}
                          step={5}
                          aria-label={`Batch Eligible % slider for ${row.name}`}
                          value={row.batchEligiblePct}
                          onChange={(e) =>
                            updateWorkloadField(row.id, 'batchEligiblePct', Number(e.target.value))
                          }
                          className="mt-1.5 w-full accent-indigo-600 cursor-pointer"
                        />
                      </div>
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
            <button
              type="button"
              onClick={handleAddRow}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 active:scale-[0.98] transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add Another Workload
            </button>

            <MagneticButton
              type="submit"
              className="group inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
            >
              Calculate Optimization Savings
              <ArrowRight
                className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </MagneticButton>
          </div>
        </form>
      </div>
    </section>
  );
}
