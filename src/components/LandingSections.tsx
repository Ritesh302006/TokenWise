import {
  ArrowRight,
  ChevronDown,
  Cpu,
  ExternalLink,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { AnimatePresence, motion, useMotionValue, useReducedMotion, useSpring } from 'motion/react';
import { lazy, Suspense, useEffect, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react';
import { MODEL_CATALOG, PRICING_VERIFIED_DATE, PROVIDER_META } from '../data/pricingCatalog';
import { analyzeWorkload, calculateBaselineCost } from '../lib/costEngine';
import type { HeroScenarioKey } from '../lib/threeSceneMath';
import type { ProviderId, WorkloadInput } from '../types/tokenwise';
import { AnimatedNumber } from './AnimatedNumber';
import {
  EASE_OUT_EXPO,
  MagneticButton,
  SceneLoadingFallback,
  SpotlightCard,
} from './MotionPrimitives';

const TokenRouterScene = lazy(() => import('./three/TokenRouterScene'));
const OptimizationWaterfallScene = lazy(() => import('./three/OptimizationWaterfallScene'));

const DEMO_SCENARIOS: Array<{
  id: string;
  shortLabel: string;
  label: string;
  summary: string;
  workload: WorkloadInput;
}> = [
  {
    id: 'support',
    shortLabel: 'Support',
    label: 'Customer Support Chatbot',
    summary: '40K monthly tickets · 2,000 input / 500 output tokens on GPT-4.1',
    workload: {
      id: 'demo-support',
      name: 'Customer Support Chatbot',
      provider: 'openai',
      modelId: 'openai-gpt-4.1',
      monthlyRequests: 40_000,
      avgInputTokens: 2_000,
      avgOutputTokens: 500,
      taskType: 'chat',
      qualityRequirement: 'good_enough',
      repeatedPrefixPct: 60,
      batchEligiblePct: 0,
    },
  },
  {
    id: 'extraction',
    shortLabel: 'Extraction',
    label: 'Invoice & Document Extraction',
    summary: '180K async runs/mo · 3,500 input / 350 output tokens on Claude Sonnet',
    workload: {
      id: 'demo-extraction',
      name: 'Document Extraction Pipeline',
      provider: 'anthropic',
      modelId: 'anthropic-claude-sonnet',
      monthlyRequests: 180_000,
      avgInputTokens: 3_500,
      avgOutputTokens: 350,
      taskType: 'classification_extraction',
      qualityRequirement: 'cheapest_that_works',
      repeatedPrefixPct: 45,
      batchEligiblePct: 80,
    },
  },
  {
    id: 'coding',
    shortLabel: 'Code Review',
    label: 'AI Code Review Copilot',
    summary: '65K PR checks/mo · 6,000 input / 900 output tokens on Claude Opus',
    workload: {
      id: 'demo-coding',
      name: 'AI Code Review Copilot',
      provider: 'anthropic',
      modelId: 'anthropic-claude-opus',
      monthlyRequests: 65_000,
      avgInputTokens: 6_000,
      avgOutputTokens: 900,
      taskType: 'code_generation',
      qualityRequirement: 'must_stay_frontier',
      repeatedPrefixPct: 50,
      batchEligiblePct: 20,
    },
  },
];

const FAQ_ITEMS = [
  {
    q: 'How does TokenWise calculate cost savings without double-counting?',
    a: 'TokenWise applies optimizations in a deterministic waterfall over disjoint traffic buckets. First, model tier calibration finds the lowest-cost qualifying model. Next, monthly traffic is split into batch-eligible requests (which receive Batch API discounts) and real-time requests (which receive prompt caching savings on repeated prefixes, followed by complexity routing only on remaining non-cached real-time dollars).',
  },
  {
    q: 'Are the model prices real or estimated?',
    a: `All base input, output, cache read/write, and batch discounts are sourced directly from official provider rate cards and verified as of ${PRICING_VERIFIED_DATE}. Guaranteed savings (model switch + Batch API) are separated clearly from estimated savings (prompt caching hit rate + complexity routing) and Meterline's hypothetical 20% committed capacity offer.`,
  },
  {
    q: 'Does downgrading models hurt production quality?',
    a: 'Only models that satisfy your chosen quality requirement ("Must stay frontier", "Good enough is fine", or "Cheapest that works") for your specific task type are recommended. Every recommendation lists concrete trade-offs and suggests a 50-prompt eval check before traffic cutover.',
  },
  {
    q: 'What happens if I share a report URL?',
    a: 'Public report URLs (/report/:id) are strictly anonymized. They display workload names, models, monthly request volumes, and spending breakdowns, and never expose email addresses, company names, or personal contact details.',
  },
  {
    q: 'Is my API key or workload prompt sent to external AI platforms?',
    a: 'No. Natural-language workload extraction runs deterministically inside TokenWise using a local parser and Zod schema validation—no external LLM APIs or third-party credentials are used. You can also add and edit every workload manually at any time.',
  },
];

interface HeroAndLandingProps {
  onStartCalculator: () => void;
  onLoadScenario: (workload: WorkloadInput) => void;
}

export function HeroSection({ onStartCalculator, onLoadScenario }: HeroAndLandingProps) {
  const [activeScenarioIdx, setActiveScenarioIdx] = useState(0);
  const [isDemoPaused, setIsDemoPaused] = useState(false);
  const prefersReduced = useReducedMotion();
  const heroRef = useRef<HTMLElement | null>(null);

  const glowX = useMotionValue(0);
  const glowY = useMotionValue(0);
  const springGlowX = useSpring(glowX, { stiffness: 120, damping: 24 });
  const springGlowY = useSpring(glowY, { stiffness: 120, damping: 24 });

  const scenarioKey: HeroScenarioKey =
    activeScenarioIdx === 1 ? 'extraction' : activeScenarioIdx === 2 ? 'code' : 'support';

  const handleSelectScenarioKey = (key: HeroScenarioKey) => {
    setIsDemoPaused(true);
    if (key === 'support') setActiveScenarioIdx(0);
    else if (key === 'extraction') setActiveScenarioIdx(1);
    else setActiveScenarioIdx(2);
  };

  useEffect(() => {
    if (isDemoPaused) return;
    const timer = window.setInterval(() => {
      setActiveScenarioIdx((prev) => (prev + 1) % DEMO_SCENARIOS.length);
    }, 5500);
    return () => window.clearInterval(timer);
  }, [isDemoPaused]);

  const handleHeroMouseMove = (e: ReactMouseEvent<HTMLElement>) => {
    if (prefersReduced || !heroRef.current) return;
    const rect = heroRef.current.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    glowX.set(nx * 56);
    glowY.set(ny * 40);
  };

  const activeScenario = DEMO_SCENARIOS[activeScenarioIdx];
  const demoAnalysis = analyzeWorkload(activeScenario.workload);

  return (
    <section
      ref={heroRef}
      onMouseMove={handleHeroMouseMove}
      className="relative overflow-hidden bg-hero-mesh text-white"
    >
      {/* Subtle GPU-only pointer-reactive ambient aura */}
      {!prefersReduced && (
        <motion.div
          aria-hidden="true"
          style={{ x: springGlowX, y: springGlowY }}
          className="pointer-events-none absolute -top-24 left-1/3 h-[420px] w-[520px] rounded-full bg-indigo-500/12 blur-3xl"
        />
      )}

      <div className="relative z-10 mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8 lg:py-24">
        <div className="grid grid-cols-1 items-stretch gap-10 lg:grid-cols-12 lg:gap-12">
          <div className="flex flex-col justify-center lg:col-span-7">
            <motion.p
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.28, ease: EASE_OUT_EXPO }}
              className="text-xs font-medium tracking-wide text-indigo-300"
            >
              Deterministic LLM FinOps · 6 Providers ·{' '}
              <span className="whitespace-nowrap">Verified {PRICING_VERIFIED_DATE}</span>
            </motion.p>

            <motion.h1
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.34, delay: 0.05, ease: EASE_OUT_EXPO }}
              className="mt-4 font-display text-[clamp(2.25rem,4.4vw,3.75rem)] font-bold leading-[1.08] tracking-tight text-white [text-wrap:balance]"
            >
              Stop Overpaying for AI APIs.
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.34, delay: 0.1, ease: EASE_OUT_EXPO }}
              className="mt-5 max-w-2xl text-base leading-relaxed text-slate-300 sm:text-lg"
            >
              Analyze your LLM usage, discover cheaper models, and reduce your AI infrastructure
              costs without compromising quality.
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.34, delay: 0.15, ease: EASE_OUT_EXPO }}
              className="mt-8 flex flex-wrap items-center gap-4"
            >
              <MagneticButton
                type="button"
                onClick={onStartCalculator}
                className="group inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-6 py-3.5 text-sm font-semibold text-white shadow-lg shadow-indigo-950/50 hover:bg-indigo-500 transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-400 cursor-pointer"
              >
                Analyze My AI Costs
                <ArrowRight
                  className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </MagneticButton>
              <a
                href="#how-it-works"
                className="inline-flex items-center justify-center rounded-lg border border-slate-700/90 bg-slate-900/70 px-6 py-3.5 text-sm font-semibold text-slate-200 hover:border-slate-500 hover:bg-slate-800/90 hover:text-white active:scale-[0.98] transition-all duration-150 whitespace-nowrap shrink-0"
              >
                See How It Works
              </a>
            </motion.div>

            {/* Animated Live Savings Demonstration */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.38, delay: 0.2, ease: EASE_OUT_EXPO }}
              onMouseEnter={() => setIsDemoPaused(true)}
              onMouseLeave={() => setIsDemoPaused(false)}
              onFocus={() => setIsDemoPaused(true)}
              onBlur={() => setIsDemoPaused(false)}
              className="mt-10 rounded-xl border border-slate-800/90 bg-slate-900/75 p-5 backdrop-blur-md shadow-xl shadow-black/25"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
                <span className="text-xs font-medium text-slate-400">
                  Live Savings Demonstration
                </span>
                <div
                  className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-950/70 p-1"
                  role="tablist"
                  aria-label="Sample workload scenarios"
                >
                  {DEMO_SCENARIOS.map((sc, idx) => {
                    const selected = activeScenarioIdx === idx;
                    return (
                      <button
                        key={sc.id}
                        type="button"
                        role="tab"
                        aria-selected={selected}
                        onClick={() => setActiveScenarioIdx(idx)}
                        className={`relative rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          selected ? 'text-white' : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {selected && (
                          <motion.span
                            layoutId="demo-scenario-tab"
                            transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
                            className="absolute inset-0 rounded-md bg-indigo-600 shadow-xs"
                          />
                        )}
                        <span className="relative z-10">{sc.shortLabel}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mt-4">
                <motion.div
                  key={activeScenario.id}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.18, ease: EASE_OUT_EXPO }}
                  className="flex flex-wrap items-baseline justify-between gap-2 min-h-[44px]"
                >
                  <div>
                    <p className="text-sm font-semibold text-white">{activeScenario.label}</p>
                    <p className="text-xs text-slate-400 mt-0.5">{activeScenario.summary}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onLoadScenario(activeScenario.workload)}
                    className="text-xs font-medium text-indigo-300 hover:text-indigo-200 underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Inspect in calculator
                  </button>
                </motion.div>

                <div className="mt-4 grid grid-cols-3 gap-4 border-t border-slate-800/80 pt-4">
                  <div>
                    <p className="text-xs text-slate-400">Current Spend</p>
                    <p className="mt-1 font-mono text-lg font-semibold text-slate-200 tabular-nums">
                      <AnimatedNumber
                        value={demoAnalysis.currentMonthlyCost}
                        formatter={(v) => `$${Math.round(v).toLocaleString('en-US')}/mo`}
                      />
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-400">Optimized</p>
                    <p className="mt-1 font-mono text-lg font-semibold text-indigo-300 tabular-nums">
                      <AnimatedNumber
                        value={demoAnalysis.optimizedMonthlyCost}
                        formatter={(v) => `$${Math.round(v).toLocaleString('en-US')}/mo`}
                      />
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-400">Annual Savings</p>
                    <p className="mt-1 font-mono text-lg font-semibold text-emerald-400 tabular-nums">
                      <AnimatedNumber
                        value={demoAnalysis.annualSavings}
                        formatter={(v) => `$${Math.round(v).toLocaleString('en-US')}/yr`}
                      />
                    </p>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>

          <motion.div
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.44, delay: 0.14, ease: EASE_OUT_EXPO }}
            className="lg:col-span-5 flex min-h-[380px] lg:min-h-[470px]"
          >
            <Suspense
              fallback={
                <SceneLoadingFallback
                  title="Initializing 3D Token Router"
                  subtitle="Preparing interactive optical routing scene"
                  minHeightClass="min-h-[380px] lg:min-h-[470px]"
                />
              }
            >
              <TokenRouterScene
                scenarioId={scenarioKey}
                recommendedModelName={`${demoAnalysis.recommendedModel.providerName} ${demoAnalysis.recommendedModel.name}`}
                savingsPercent={demoAnalysis.percentageReduction}
                onSelectScenario={handleSelectScenarioKey}
              />
            </Suspense>
          </motion.div>
        </div>
      </div>
    </section>
  );
}

export function SupportedProvidersSection() {
  const providers = Object.entries(PROVIDER_META) as Array<
    [ProviderId, (typeof PROVIDER_META)[ProviderId]]
  >;

  return (
    <section id="providers" className="scroll-mt-20 border-b border-slate-200 bg-white py-16 sm:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.3, ease: EASE_OUT_EXPO }}
          className="max-w-2xl"
        >
          <p className="text-xs font-semibold tracking-wide text-indigo-700">
            Supported AI Providers
          </p>
          <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl [text-wrap:balance]">
            Verified pricing across six flagship and open-weight providers
          </h2>
          <p className="mt-3 text-base text-slate-600">
            Compare flagship, mid-tier, and small models side-by-side with official input, output,
            prompt caching, and batch API rates.
          </p>
        </motion.div>

        <div className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {providers.map(([id, meta], index) => {
            const models = MODEL_CATALOG.filter((m) => m.provider === id);
            return (
              <SpotlightCard
                key={id}
                delay={Math.min(index * 0.05, 0.25)}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-6 transition-all duration-200 hover:-translate-y-0.5 hover:border-indigo-300/80 hover:bg-white hover:shadow-md hover:shadow-slate-900/5"
              >
                <div>
                  <div className="flex items-baseline justify-between gap-3">
                    <h3 className="font-display text-lg font-bold text-slate-950">{meta.name}</h3>
                    <span className="text-xs font-medium text-slate-500">{meta.badge}</span>
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">{meta.description}</p>

                  <ul className="mt-4 space-y-1.5 border-t border-slate-200/80 pt-3">
                    {models.slice(0, 3).map((m) => (
                      <li key={m.id} className="flex items-center justify-between text-xs">
                        <span className="font-medium text-slate-800">{m.name}</span>
                        <span className="font-mono text-slate-500 tabular-nums">
                          ${m.inputPer1M.toFixed(2)} / ${m.outputPer1M.toFixed(2)} per 1M
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                <a
                  href={meta.pricingUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-700 hover:text-indigo-900 transition-colors"
                >
                  Official pricing source
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </SpotlightCard>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export function HowItWorksSection() {
  const [activeStep, setActiveStep] = useState(0);

  const steps = [
    {
      num: '01. Model Tier Calibration',
      title: 'Right-size models to your quality bar',
      body: 'Match each workload to the lowest-cost model that satisfies your exact quality constraint—whether frontier reasoning, balanced production chat, or high-volume extraction.',
    },
    {
      num: '02. Prompt & Context Caching',
      title: 'Stop paying full price for static prefixes',
      body: 'Apply verified provider cache read and write pricing on repeated system prompts, tool schemas, and RAG documents (up to 90% input cost reduction on supported models).',
    },
    {
      num: '03. 24-Hour Batch Offloading',
      title: 'Cut async inference bills in half',
      body: 'Partition non-urgent evaluations, nightly summarizations, and bulk extraction to provider Batch APIs for a flat 50% token discount without touching real-time traffic.',
    },
    {
      num: '04. Complexity-Based Routing',
      title: 'Route simple prompts to compact models',
      body: 'Keep flagship models for hard edge cases while routing straightforward real-time queries (~40% typical share) to small models without double-counting cached or batched tokens.',
    },
  ];

  return (
    <section id="how-it-works" className="scroll-mt-20 border-b border-slate-200 bg-slate-50 py-16 sm:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <p className="text-xs font-semibold tracking-wide text-indigo-700">
              How TokenWise Works
            </p>
            <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl [text-wrap:balance]">
              Four non-overlapping optimization levers, ordered to prevent double-counting
            </h2>
            <p className="mt-3 text-base text-slate-600">
              Select or hover any lever below—or click a 3D layer—to inspect how each stage lowers
              spend without double-counting.
            </p>

            <div className="mt-8 space-y-3">
              {steps.map((s, idx) => {
                const isSelected = activeStep === idx;
                return (
                  <motion.button
                    key={s.num}
                    type="button"
                    onClick={() => setActiveStep(idx)}
                    onMouseEnter={() => setActiveStep(idx)}
                    aria-pressed={isSelected}
                    initial={{ opacity: 0, x: -10 }}
                    whileInView={{ opacity: 1, x: 0 }}
                    viewport={{ once: true, amount: 0.2 }}
                    transition={{ duration: 0.26, delay: idx * 0.06, ease: EASE_OUT_EXPO }}
                    className={`relative w-full rounded-xl border p-4 text-left transition-colors duration-200 cursor-pointer ${
                      isSelected
                        ? 'border-indigo-300 text-slate-950'
                        : 'border-slate-200/70 bg-transparent hover:border-slate-300 hover:bg-white/60'
                    }`}
                  >
                    {isSelected && (
                      <motion.span
                        layoutId="waterfall-step-bg"
                        transition={{ duration: 0.24, ease: EASE_OUT_EXPO }}
                        className="absolute inset-0 rounded-xl bg-white shadow-sm ring-1 ring-indigo-500/15"
                      />
                    )}
                    <div className="relative z-10">
                      <p
                        className={`text-xs font-semibold ${
                          isSelected ? 'text-indigo-700' : 'text-slate-500'
                        }`}
                      >
                        {s.num}
                      </p>
                      <h3 className="mt-1 font-display text-base font-semibold text-slate-950">
                        {s.title}
                      </h3>
                      <p className="mt-1 text-sm leading-relaxed text-slate-600">{s.body}</p>
                    </div>
                  </motion.button>
                );
              })}
            </div>
          </div>

          <motion.div
            initial={{ opacity: 0, y: 10 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.08 }}
            transition={{ duration: 0.24, ease: EASE_OUT_EXPO }}
            className="lg:col-span-6"
          >
            <div className="overflow-hidden rounded-2xl border border-slate-800/90 bg-[#070b16] shadow-xl shadow-slate-900/15">
              <Suspense
                fallback={
                  <SceneLoadingFallback
                    title="Loading 3D Waterfall Sculpture"
                    subtitle="Assembling interactive 4-tier optimization geometry"
                    minHeightClass="aspect-[4/3]"
                  />
                }
              >
                <OptimizationWaterfallScene
                  activeStep={activeStep}
                  onSelectStep={setActiveStep}
                />
              </Suspense>

              <div className="grid grid-cols-1 gap-4 border-t border-slate-800/80 p-6 text-white sm:grid-cols-3">
                <div className="rounded-lg border border-slate-800 bg-slate-900/80 p-3.5 transition-colors hover:border-emerald-500/40">
                  <ShieldCheck className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                  <p className="mt-2 text-xs font-semibold">Guaranteed Savings</p>
                  <p className="mt-1 text-xs text-slate-400">
                    Model swaps and published 50% Batch API rates.
                  </p>
                </div>
                <div className="rounded-lg border border-slate-800 bg-slate-900/80 p-3.5 transition-colors hover:border-indigo-500/40">
                  <Zap className="h-4 w-4 text-indigo-400" aria-hidden="true" />
                  <p className="mt-2 text-xs font-semibold">Estimated Savings</p>
                  <p className="mt-1 text-xs text-slate-400">
                    Prefix cache hit rates and 40% complexity routing.
                  </p>
                </div>
                <div className="rounded-lg border border-slate-800 bg-slate-900/80 p-3.5 transition-colors hover:border-sky-500/40">
                  <Cpu className="h-4 w-4 text-sky-400" aria-hidden="true" />
                  <p className="mt-2 text-xs font-semibold">Committed Capacity</p>
                  <p className="mt-1 text-xs text-slate-400">
                    Hypothetical 20% Meterline tier shown separately.
                  </p>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}

export function ComparisonAndFaqSection() {
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const sampleWorkload = {
    monthlyRequests: 50_000,
    avgInputTokens: 2_000,
    avgOutputTokens: 500,
  };
  const featuredModels = MODEL_CATALOG.filter((m) =>
    [
      'anthropic-claude-opus',
      'openai-gpt-4.1',
      'google-gemini-pro',
      'mistral-large',
      'openai-gpt-4.1-mini',
      'google-gemini-flash',
      'deepseek-v4-flash',
      'groq-gpt-oss-120b',
      'google-gemini-flash-lite',
    ].includes(m.id)
  );

  return (
    <>
      <section id="comparison" className="scroll-mt-20 border-b border-slate-200 bg-white py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.28, ease: EASE_OUT_EXPO }}
            className="max-w-2xl"
          >
            <p className="text-xs font-semibold tracking-wide text-indigo-700">
              Example Cost Comparison
            </p>
            <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl [text-wrap:balance]">
              Same workload, drastically different monthly bills
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              Calculated deterministically for{' '}
              <span className="font-semibold text-slate-900">50,000 monthly requests</span> at
              2,000 input tokens and 500 output tokens per request (100M input / 25M output tokens).
            </p>
          </motion.div>

          <div className="mt-8 overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50/90 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3.5">Provider &amp; Model</th>
                  <th className="px-4 py-3.5">Quality Tier</th>
                  <th className="px-4 py-3.5 text-right">Input / 1M</th>
                  <th className="px-4 py-3.5 text-right">Output / 1M</th>
                  <th className="px-4 py-3.5 text-right">Cache Read / 1M</th>
                  <th className="px-4 py-3.5 text-right">Monthly Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {featuredModels.map((model, idx) => {
                  const cost = calculateBaselineCost(sampleWorkload, model).totalCost;
                  return (
                    <motion.tr
                      key={model.id}
                      initial={{ opacity: 0, y: 6 }}
                      whileInView={{ opacity: 1, y: 0 }}
                      viewport={{ once: true, amount: 0.1 }}
                      transition={{
                        duration: 0.22,
                        delay: Math.min(idx * 0.03, 0.22),
                        ease: EASE_OUT_EXPO,
                      }}
                      className="hover:bg-indigo-50/40 transition-colors duration-150"
                    >
                      <td className="px-4 py-3 font-medium text-slate-950">
                        {model.providerName} · {model.name}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600 capitalize">
                        {model.tier.replace('_', '-')}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-slate-700 tabular-nums">
                        ${model.inputPer1M.toFixed(2)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-slate-700 tabular-nums">
                        ${model.outputPer1M.toFixed(2)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-slate-700 tabular-nums">
                        {model.supportsPromptCaching ? `$${model.cacheReadPer1M.toFixed(3)}` : '—'}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-semibold text-slate-950 tabular-nums">
                        ${cost.toFixed(2)}
                      </td>
                    </motion.tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section id="faq" className="scroll-mt-20 border-b border-slate-200 bg-slate-50 py-16 sm:py-20">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <p className="text-xs font-semibold tracking-wide text-indigo-700">FAQ</p>
            <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">
              Frequently asked questions
            </h2>
          </div>

          <div className="mt-10 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white overflow-hidden">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={item.q}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="flex w-full items-center justify-between gap-4 px-6 py-4 text-left text-sm font-semibold text-slate-950 hover:bg-slate-50/90 transition-colors cursor-pointer"
                  >
                    <span>{item.q}</span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-slate-500 transition-transform duration-200 ${
                        isOpen ? 'rotate-180 text-indigo-600' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
                        className="overflow-hidden"
                      >
                        <div className="px-6 pb-5 text-sm leading-relaxed text-slate-600">
                          {item.a}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </>
  );
}
