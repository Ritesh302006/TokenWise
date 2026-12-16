import { ArrowLeft } from 'lucide-react';
import { motion } from 'motion/react';
import { MODEL_CATALOG, PRICING_VERIFIED_DATE } from '../data/pricingCatalog';
import { EASE_OUT_EXPO } from './MotionPrimitives';

interface PageProps {
  onBack: () => void;
}

export function DocsPage({ onBack }: PageProps) {
  return (
    <motion.main
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.26, ease: EASE_OUT_EXPO }}
      className="mx-auto max-w-4xl px-4 py-14 sm:px-6 lg:px-8"
    >
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-700 hover:underline cursor-pointer"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        Back to Calculator
      </button>

      <h1 className="mt-4 font-display text-3xl font-bold tracking-tight text-slate-950">
        TokenWise Methodology & Pricing Documentation
      </h1>
      <p className="mt-2 text-sm text-slate-600">
        Pricing verified {PRICING_VERIFIED_DATE} across OpenAI, Anthropic, Google Gemini, Mistral,
        DeepSeek, and Groq.
      </p>

      <div className="mt-8 space-y-6 rounded-xl border border-slate-200 bg-white p-6 sm:p-8 text-sm leading-relaxed text-slate-700">
        <section>
          <h2 className="font-display text-lg font-bold text-slate-950">
            1. Deterministic Cost Waterfall (Anti-Double-Counting)
          </h2>
          <p className="mt-2">
            TokenWise never delegates arithmetic to an LLM. All cost math is computed sequentially in
            TypeScript over disjoint traffic partitions:
          </p>
          <ol className="mt-3 list-decimal space-y-2 pl-5">
            <li>
              <strong>Model Downgrade (Guaranteed):</strong> Evaluates eligible models in the
              catalog that meet the workload&apos;s quality requirement and task alignment, selecting
              the lowest-cost model.
            </li>
            <li>
              <strong>Batch Pricing (Guaranteed):</strong> Applies the model&apos;s published Batch
              API discount (typically 50%) strictly to the batch-eligible share of traffic.
            </li>
            <li>
              <strong>Prompt Caching (Estimated):</strong> Applies provider-specific cache read and
              write prices strictly to the real-time traffic share whenever the repeated prefix
              meets the provider&apos;s minimum token threshold.
            </li>
            <li>
              <strong>Model Routing (Estimated):</strong> Applies an estimated 40% small-model
              offload ratio strictly to remaining non-cached real-time dollars so cached or batched
              tokens are never discounted twice.
            </li>
            <li>
              <strong>Committed Capacity (Hypothetical):</strong> Models Meterline&apos;s assumed
              20% additional discount separately from direct optimization totals.
            </li>
          </ol>
        </section>

        <section>
          <h2 className="font-display text-lg font-bold text-slate-950">
            2. Model Catalog Reference ({MODEL_CATALOG.length} Models)
          </h2>
          <div className="mt-3 overflow-x-auto rounded-lg border border-slate-200">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-slate-50 font-semibold text-slate-600">
                <tr>
                  <th className="px-3 py-2.5">Provider</th>
                  <th className="px-3 py-2.5">Model</th>
                  <th className="px-3 py-2.5">Tier</th>
                  <th className="px-3 py-2.5 text-right">In / 1M</th>
                  <th className="px-3 py-2.5 text-right">Out / 1M</th>
                  <th className="px-3 py-2.5 text-right">Batch</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {MODEL_CATALOG.map((m) => (
                  <tr key={m.id}>
                    <td className="px-3 py-2 font-medium text-slate-900">{m.providerName}</td>
                    <td className="px-3 py-2 text-slate-800">{m.name}</td>
                    <td className="px-3 py-2 capitalize text-slate-600">{m.tier.replace('_', '-')}</td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums">${m.inputPer1M.toFixed(3)}</td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums">${m.outputPer1M.toFixed(3)}</td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums">{m.batchDiscountPct}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </motion.main>
  );
}

export function PrivacyPage({ onBack }: PageProps) {
  return (
    <motion.main
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.26, ease: EASE_OUT_EXPO }}
      className="mx-auto max-w-3xl px-4 py-14 sm:px-6 lg:px-8"
    >
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-700 hover:underline cursor-pointer"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        Back to TokenWise
      </button>
      <h1 className="mt-4 font-display text-3xl font-bold text-slate-950">Privacy Policy</h1>
      <div className="mt-6 space-y-4 rounded-xl border border-slate-200 bg-white p-6 text-sm leading-relaxed text-slate-700">
        <p>
          TokenWise collects only the workload parameters you choose to analyze and, optionally,
          your email address, company name, and job role if you generate a saved report summary or
          register for price-drop alerts. Records are stored locally in the application&apos;s
          built-in SQLite database without calling external third-party platforms.
        </p>
        <p>
          <strong>Public Report Anonymization:</strong> Shareable URLs under{' '}
          <code className="font-mono text-xs">/report/:id</code> contain only technical workload
          volumes, model selections, and cost calculations. Email addresses, company names, and job
          roles are stored separately and are never included in public report responses or Open Graph
          cards.
        </p>
        <p>
          <strong>Workload Extraction Privacy:</strong> Natural-language descriptions submitted to
          the workload extractor are parsed deterministically inside the application server without
          sending prompts to external AI providers.
        </p>
      </div>
    </motion.main>
  );
}

export function TermsPage({ onBack }: PageProps) {
  return (
    <motion.main
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.26, ease: EASE_OUT_EXPO }}
      className="mx-auto max-w-3xl px-4 py-14 sm:px-6 lg:px-8"
    >
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-700 hover:underline cursor-pointer"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        Back to TokenWise
      </button>
      <h1 className="mt-4 font-display text-3xl font-bold text-slate-950">Terms of Service</h1>
      <div className="mt-6 space-y-4 rounded-xl border border-slate-200 bg-white p-6 text-sm leading-relaxed text-slate-700">
        <p>
          TokenWise provides deterministic cost estimates based on publicly documented provider
          pricing as of {PRICING_VERIFIED_DATE}. Actual production bills depend on provider rate
          changes, cache hit ratios, prompt token lengths, and evaluation outcomes.
        </p>
        <p>
          Meterline committed capacity discounts (20%) represent a hypothetical commercial benchmark
          and do not constitute a binding service agreement. Always benchmark alternative models on
          your own evaluation suite before switching production traffic.
        </p>
      </div>
    </motion.main>
  );
}
