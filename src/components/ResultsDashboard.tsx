import {
  ArrowRight,
  Bell,
  Check,
  Copy,
  Download,
  ExternalLink,
  Info,
  Share2,
  ShieldCheck,
} from 'lucide-react';
import { motion } from 'motion/react';
import { lazy, Suspense, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { PRICING_VERIFIED_DATE } from '../data/pricingCatalog';
import type { LeadCaptureInput, PortfolioAnalysis } from '../types/tokenwise';
import { AnimatedNumber } from './AnimatedNumber';
import { SceneLoadingFallback, SpotlightCard } from './MotionPrimitives';

const SavingsTopologyScene = lazy(() => import('./three/SavingsTopologyScene'));

interface ResultsDashboardProps {
  analysis: PortfolioAnalysis;
  isPublicReport?: boolean;
  existingReportId?: string | null;
}

const EASE_OUT_EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1];

function formatUsd(val: number): string {
  return val.toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: val > 0 && val < 10 ? 2 : 0,
    maximumFractionDigits: val > 0 && val < 10 ? 2 : 0,
  });
}

export function ResultsDashboard({
  analysis,
  isPublicReport = false,
  existingReportId = null,
}: ResultsDashboardProps) {
  const [shareUrl, setShareUrl] = useState<string | null>(
    existingReportId ? `${window.location.origin}/report/${existingReportId}` : null
  );
  const [reportId, setReportId] = useState<string | null>(existingReportId);
  const [savingShare, setSavingShare] = useState(false);
  const [shareError, setShareError] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedSummary, setCopiedSummary] = useState(false);

  // Lead capture state (only shown after user sees results on interactive dashboard)
  const [leadForm, setLeadForm] = useState<LeadCaptureInput>({
    email: '',
    companyName: '',
    jobRole: '',
    monthlySpendBand: '',
    subscribePriceAlerts: true,
  });
  const [honeypot, setHoneypot] = useState('');
  const [leadSubmitting, setLeadSubmitting] = useState(false);
  const [leadError, setLeadError] = useState<string | null>(null);
  const [leadSuccess, setLeadSuccess] = useState<{
    shareUrl: string;
    summaryText: string;
    storageBackend: string;
  } | null>(null);

  // Price-drop alert state for < $50/mo efficient workloads
  const [alertEmail, setAlertEmail] = useState('');
  const [alertSubmitting, setAlertSubmitting] = useState(false);
  const [alertDone, setAlertDone] = useState(false);
  const [alertError, setAlertError] = useState<string | null>(null);

  const beforeAfterChartData = analysis.workloads.map((w) => ({
    name: w.workload.name.length > 20 ? `${w.workload.name.slice(0, 18)}…` : w.workload.name,
    Current: Number(w.currentMonthlyCost.toFixed(2)),
    Optimized: Number(w.optimizedMonthlyCost.toFixed(2)),
    WithCommitted: Number(w.optimizedWithCommittedCost.toFixed(2)),
  }));

  const leverChartData = [
    {
      name: 'Downgrade',
      amount: Number(analysis.leverTotals.modelDowngradeSavings.toFixed(2)),
      color: '#4338ca',
    },
    {
      name: 'Caching',
      amount: Number(analysis.leverTotals.promptCachingSavings.toFixed(2)),
      color: '#059669',
    },
    {
      name: 'Batch API',
      amount: Number(analysis.leverTotals.batchPricingSavings.toFixed(2)),
      color: '#0284c7',
    },
    {
      name: 'Routing',
      amount: Number(analysis.leverTotals.modelRoutingSavings.toFixed(2)),
      color: '#7c3aed',
    },
    {
      name: 'Committed',
      amount: Number(analysis.leverTotals.committedCapacityHypotheticalSavings.toFixed(2)),
      color: '#64748b',
    },
  ];

  const handleGenerateShareLink = async () => {
    setSavingShare(true);
    setShareError(null);
    try {
      const res = await fetch('/api/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          workloads: analysis.workloads.map((w) => w.workload),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Could not save report.');
      }
      setReportId(data.id);
      setShareUrl(`${window.location.origin}/report/${data.id}`);
    } catch (err) {
      setShareError(err instanceof Error ? err.message : 'Unable to save public report.');
    } finally {
      setSavingShare(false);
    }
  };

  const handleCopyShareUrl = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // Clipboard fallback ignored cleanly
    }
  };

  const handleLeadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLeadSubmitting(true);
    setLeadError(null);

    try {
      const res = await fetch('/api/leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reportId,
          workloads: analysis.workloads.map((w) => w.workload),
          lead: leadForm,
          honeypot,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Failed to save report and contact details.');
      }
      const nextUrl = `${window.location.origin}/report/${data.reportId}`;
      setReportId(data.reportId);
      setShareUrl(nextUrl);
      setLeadSuccess({
        shareUrl: nextUrl,
        summaryText: data.summaryText || '',
        storageBackend: data.storageBackend || 'sqlite',
      });
    } catch (err) {
      setLeadError(err instanceof Error ? err.message : 'Unable to submit form.');
    } finally {
      setLeadSubmitting(false);
    }
  };

  const handleDownloadSummary = () => {
    if (!leadSuccess?.summaryText) return;
    const blob = new Blob([leadSuccess.summaryText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tokenwise-report-${reportId || 'summary'}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleCopySummary = async () => {
    if (!leadSuccess?.summaryText) return;
    try {
      await navigator.clipboard.writeText(leadSuccess.summaryText);
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 2000);
    } catch {
      // Clipboard fallback ignored cleanly
    }
  };

  const handleSubscribeAlerts = async (e: React.FormEvent) => {
    e.preventDefault();
    setAlertSubmitting(true);
    setAlertError(null);
    try {
      const res = await fetch('/api/alerts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reportId,
          email: alertEmail,
          watchedModels: analysis.workloads.map((w) => w.currentModel.id),
          honeypot,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Could not subscribe to price alerts.');
      }
      setAlertDone(true);
    } catch (err) {
      setAlertError(err instanceof Error ? err.message : 'Subscription failed.');
    } finally {
      setAlertSubmitting(false);
    }
  };

  return (
    <section
      id="results-dashboard"
      data-testid="results-dashboard"
      className="scroll-mt-20 border-b border-slate-200 bg-slate-50 py-14 sm:py-16"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-10">
        {/* Header & Share Action */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold tracking-wide text-indigo-700">
              {isPublicReport ? 'Shared Public Cost Report' : 'Optimization Results Dashboard'}
            </p>
            <h2 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">
              {analysis.workloads.length}{' '}
              {analysis.workloads.length === 1 ? 'Workload' : 'Workloads'} Analyzed
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Deterministic calculations · Official provider rates verified {PRICING_VERIFIED_DATE}{' '}
              · Zero double-counting
            </p>
          </div>

          {!isPublicReport && (
            <div className="flex flex-wrap items-center gap-3">
              {!shareUrl ? (
                <button
                  type="button"
                  onClick={handleGenerateShareLink}
                  disabled={savingShare}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:border-indigo-300 hover:bg-indigo-50/40 active:scale-[0.98] disabled:opacity-60 transition-all cursor-pointer"
                >
                  <Share2 className="h-3.5 w-3.5 text-indigo-600" aria-hidden="true" />
                  {savingShare ? 'Creating share link...' : 'Save & Share Public Link'}
                </button>
              ) : (
                <div className="flex items-center gap-2 rounded-lg border border-indigo-200 bg-white px-3 py-1.5 shadow-xs">
                  <a
                    href={`/report/${reportId}`}
                    className="text-xs font-mono font-medium text-indigo-700 hover:underline truncate max-w-[220px]"
                  >
                    /report/{reportId}
                  </a>
                  <button
                    type="button"
                    onClick={handleCopyShareUrl}
                    className="inline-flex items-center gap-1 rounded bg-indigo-50 px-2 py-1 text-xs font-semibold text-indigo-800 hover:bg-indigo-100 active:scale-[0.97] transition-all cursor-pointer"
                  >
                    {copiedLink ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                    {copiedLink ? 'Copied' : 'Copy'}
                  </button>
                </div>
              )}
              {shareError && <span className="text-xs text-rose-700">{shareError}</span>}
            </div>
          )}
        </div>

        {/* Main 5-KPI Strip */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {[
            {
              label: 'Current Monthly Spend',
              val: (
                <AnimatedNumber
                  value={analysis.totalCurrentMonthlyCost}
                  formatter={formatUsd}
                />
              ),
              sub: 'Baseline rate cards',
              valueColor: 'text-slate-950',
              dark: false,
            },
            {
              label: 'Optimized Monthly Spend',
              val: (
                <AnimatedNumber
                  value={analysis.totalOptimizedMonthlyCost}
                  formatter={formatUsd}
                />
              ),
              sub: `Guaranteed: ${formatUsd(analysis.totalGuaranteedMonthlySavings)}/mo saved`,
              valueColor: 'text-indigo-700',
              dark: false,
            },
            {
              label: 'Monthly Savings',
              val: (
                <AnimatedNumber
                  value={analysis.totalMonthlySavings}
                  formatter={formatUsd}
                />
              ),
              sub: `Est. portion: ${formatUsd(analysis.totalEstimatedMonthlySavings)}/mo`,
              valueColor: 'text-emerald-700',
              dark: false,
            },
            {
              label: 'Annual Savings',
              val: (
                <AnimatedNumber
                  value={analysis.totalAnnualSavings}
                  formatter={formatUsd}
                />
              ),
              sub: '12-month projected',
              valueColor: 'text-emerald-700',
              dark: false,
            },
            {
              label: 'Percentage Reduction',
              val: (
                <AnimatedNumber
                  value={analysis.totalPercentageReduction}
                  formatter={(v) => `${v.toFixed(1)}%`}
                />
              ),
              sub: `With Meterline (-20% hyp.): ${formatUsd(analysis.totalOptimizedWithCommittedCost)}/mo`,
              valueColor: 'text-white',
              dark: true,
            },
          ].map((kpi, idx) => (
            <SpotlightCard
              key={kpi.label}
              dark={kpi.dark}
              delay={idx * 0.04}
              className={
                kpi.dark
                  ? 'rounded-xl border border-indigo-900/50 bg-[#080d1a] p-5 text-white shadow-md shadow-indigo-950/20'
                  : 'rounded-xl border border-slate-200 bg-white p-5 transition-colors hover:border-indigo-300/80'
              }
            >
              <p className={`text-xs font-medium ${kpi.dark ? 'text-slate-300' : 'text-slate-500'}`}>
                {kpi.label}
              </p>
              <p className={`mt-2 font-mono text-2xl font-bold tabular-nums ${kpi.valueColor}`}>
                {kpi.val}
              </p>
              <p
                className={`mt-1 text-xs tabular-nums ${
                  kpi.dark ? 'text-indigo-300' : 'text-slate-500'
                }`}
              >
                {kpi.sub}
              </p>
            </SpotlightCard>
          ))}
        </div>

        {/* Animated Savings Composition Bar */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.16, ease: EASE_OUT_EXPO }}
          className="rounded-xl border border-slate-200 bg-white px-5 py-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-slate-800">
              Spend Retention vs. Total Optimization Savings
            </span>
            <span className="font-mono text-slate-600 tabular-nums">
              {formatUsd(analysis.totalOptimizedMonthlyCost)} optimized ·{' '}
              <span className="font-semibold text-emerald-700">
                {analysis.totalPercentageReduction.toFixed(1)}% saved
              </span>
            </span>
          </div>
          <div className="mt-2.5 flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
            <motion.div
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ duration: 0.65, delay: 0.2, ease: EASE_OUT_EXPO }}
              style={{
                width: `${Math.max(2, 100 - analysis.totalPercentageReduction)}%`,
                transformOrigin: 'left',
              }}
              className="h-full bg-indigo-600"
              title="Remaining optimized spend"
            />
            <motion.div
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ duration: 0.75, delay: 0.28, ease: EASE_OUT_EXPO }}
              style={{
                width: `${Math.max(0, Math.min(98, analysis.totalPercentageReduction))}%`,
                transformOrigin: 'left',
              }}
              className="h-full bg-emerald-500"
              title="Monthly savings identified"
            />
          </div>
        </motion.div>

        {/* Business Rule Banners (> $1,000/mo -> Meterline, < $50/mo -> Efficient + Price Alerts) */}
        {analysis.businessRecommendation === 'introduce_meterline' && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28, ease: EASE_OUT_EXPO }}
            data-testid="meterline-banner"
            className="rounded-xl border border-indigo-500/30 bg-hero-mesh p-6 text-white sm:p-8 shadow-lg shadow-slate-950/15"
          >
            <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
              <div className="max-w-3xl">
                <p className="text-xs font-semibold tracking-wide text-indigo-300">
                  High-Impact Spend Profile · Over $1,000/mo Savings Identified
                </p>
                <h3 className="mt-2 font-display text-xl font-bold sm:text-2xl">
                  Automate these savings and unlock committed capacity with Meterline
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-300">
                  At your current volume, implementing model routing, prompt cache alignment, and
                  async batching saves{' '}
                  <span className="font-mono font-semibold text-white tabular-nums">
                    {formatUsd(analysis.totalMonthlySavings)}/mo
                  </span>
                  . Meterline&apos;s hypothetical 20% committed capacity tier could lower your
                  optimized spend further to{' '}
                  <span className="font-mono font-semibold text-indigo-300 tabular-nums">
                    {formatUsd(analysis.totalOptimizedWithCommittedCost)}/mo
                  </span>{' '}
                  (additional{' '}
                  <span className="font-mono tabular-nums">
                    {formatUsd(analysis.totalHypotheticalCommittedSavings)}/mo
                  </span>{' '}
                  hypothetical offer).
                </p>
              </div>
              {!isPublicReport && (
                <a
                  href="#lead-capture"
                  className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-3 text-sm font-semibold text-white hover:bg-indigo-500 active:scale-[0.98] transition-all whitespace-nowrap shrink-0 self-start lg:self-center"
                >
                  Request Meterline Intro
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </a>
              )}
            </div>
          </motion.div>
        )}

        {analysis.businessRecommendation === 'already_efficient' && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28, ease: EASE_OUT_EXPO }}
            data-testid="efficient-banner"
            className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-6"
          >
            <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
              <div className="max-w-2xl">
                <div className="flex items-center gap-2 text-emerald-900">
                  <ShieldCheck className="h-5 w-5 text-emerald-700" aria-hidden="true" />
                  <h3 className="font-display text-lg font-bold">
                    Your current configuration is already efficient
                  </h3>
                </div>
                <p className="mt-1.5 text-sm text-emerald-950/80">
                  Total direct optimization upside is under $50/month (
                  <span className="font-mono font-semibold tabular-nums">
                    {formatUsd(analysis.totalMonthlySavings)}/mo
                  </span>
                  ). Rather than re-architecting today, subscribe to instant price-drop alerts when
                  providers lower token rates on your models.
                </p>
              </div>

              {!isPublicReport && (
                <div className="w-full max-w-md">
                  {alertDone ? (
                    <p className="rounded-lg border border-emerald-300 bg-white px-4 py-3 text-xs font-semibold text-emerald-800">
                      Subscribed. We&apos;ll notify {alertEmail} when watched provider rates drop.
                    </p>
                  ) : (
                    <form onSubmit={handleSubscribeAlerts} className="flex flex-col gap-2 sm:flex-row">
                      <label htmlFor="price-alert-email" className="sr-only">
                        Email for price drop alerts
                      </label>
                      <input
                        id="price-alert-email"
                        type="email"
                        required
                        value={alertEmail}
                        onChange={(e) => setAlertEmail(e.target.value)}
                        placeholder="you@company.com"
                        className="flex-1 rounded-lg border border-emerald-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={alertSubmitting}
                        className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-800 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-900 active:scale-[0.98] transition-all whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Bell className="h-3.5 w-3.5" aria-hidden="true" />
                        {alertSubmitting ? 'Saving...' : 'Price-Drop Alerts'}
                      </button>
                    </form>
                  )}
                  {alertError && <p className="mt-1 text-xs text-rose-700">{alertError}</p>}
                </div>
              )}
            </div>
          </motion.div>
        )}

        {/* Interactive 3D Spend & Savings Topology */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.1 }}
          transition={{ duration: 0.3, ease: EASE_OUT_EXPO }}
        >
          <Suspense
            fallback={
              <SceneLoadingFallback
                title="Loading 3D Spend Topology"
                subtitle="Building live architectural workload pillars"
                minHeightClass="h-[320px] sm:h-[360px]"
              />
            }
          >
            <SavingsTopologyScene workloads={analysis.workloads} />
          </Suspense>
        </motion.div>

        {/* Recharts Visualizations */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.15 }}
            transition={{ duration: 0.3, ease: EASE_OUT_EXPO }}
            className="rounded-xl border border-slate-200 bg-white p-6"
          >
            <h3 className="font-display text-base font-bold text-slate-950">
              Before &amp; After Monthly Spend by Workload
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Current baseline vs. optimized spend vs. hypothetical Meterline committed capacity
            </p>
            <div className="mt-5 h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={beforeAfterChartData} margin={{ top: 10, right: 16, left: 0, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#475569' }} />
                  <YAxis
                    tick={{ fontSize: 12, fill: '#475569' }}
                    tickFormatter={(v) => `$${v}`}
                  />
                  <Tooltip
                    formatter={(value: unknown) => [`$${Number(value).toFixed(2)}`, '']}
                    contentStyle={{
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="Current" fill="#0f172a" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Optimized" fill="#4f46e5" radius={[4, 4, 0, 0]} />
                  <Bar
                    dataKey="WithCommitted"
                    name="With Meterline (-20% Hyp.)"
                    fill="#818cf8"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.15 }}
            transition={{ duration: 0.3, delay: 0.06, ease: EASE_OUT_EXPO }}
            className="rounded-xl border border-slate-200 bg-white p-6"
          >
            <h3 className="font-display text-base font-bold text-slate-950">
              Monthly Savings by Optimization Lever
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Disjoint waterfall breakdown — each dollar of savings is counted at most once
            </p>
            <div className="mt-5 h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={leverChartData} margin={{ top: 10, right: 16, left: 0, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="name" interval={0} tick={{ fontSize: 12, fill: '#475569' }} />
                  <YAxis
                    tick={{ fontSize: 12, fill: '#475569' }}
                    tickFormatter={(v) => `$${v}`}
                  />
                  <Tooltip
                    formatter={(value: unknown) => [`$${Number(value).toFixed(2)}/mo`, 'Monthly Savings']}
                    contentStyle={{
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="amount" radius={[4, 4, 0, 0]}>
                    {leverChartData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </motion.div>
        </div>

        {/* Guaranteed vs Estimated vs Hypothetical Methodology Note */}
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-start gap-3">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" aria-hidden="true" />
            <div className="text-xs leading-relaxed text-slate-600">
              <span className="font-semibold text-slate-900">
                Guaranteed vs. Estimated vs. Hypothetical Savings:
              </span>{' '}
              Published model switches ({formatUsd(analysis.leverTotals.modelDowngradeSavings)}/mo)
              and Batch API discounts ({formatUsd(analysis.leverTotals.batchPricingSavings)}/mo)
              reflect deterministic rate-card math (
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                {formatUsd(analysis.totalGuaranteedMonthlySavings)}/mo
              </span>{' '}
              guaranteed). Prompt caching ({formatUsd(analysis.leverTotals.promptCachingSavings)}
              /mo) and complexity routing ({formatUsd(analysis.leverTotals.modelRoutingSavings)}/mo)
              depend on cache hit rates and query complexity distribution (
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                {formatUsd(analysis.totalEstimatedMonthlySavings)}/mo
              </span>{' '}
              estimated). Meterline&apos;s additional 20% committed capacity discount (
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                {formatUsd(analysis.totalHypotheticalCommittedSavings)}/mo
              </span>
              ) is a hypothetical commercial offer shown separately.
            </div>
          </div>
        </div>

        {/* Per-Workload Breakdown & Top 3 Model Alternatives */}
        <div className="space-y-6">
          <h3 className="font-display text-xl font-bold text-slate-950">
            Per-Workload Recommendations &amp; Top 3 Alternatives
          </h3>

          {analysis.workloads.map((item, idx) => (
            <motion.div
              key={item.workload.id}
              initial={{ opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.1 }}
              transition={{ duration: 0.28, ease: EASE_OUT_EXPO }}
              data-testid="workload-result-card"
              className="rounded-xl border border-slate-200 bg-white p-6"
            >
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
                <div>
                  <p className="text-xs font-medium text-slate-500">
                    Workload 0{idx + 1} · {item.workload.taskType.replaceAll('_', ' ')} ·{' '}
                    {item.workload.monthlyRequests.toLocaleString()} req/mo
                  </p>
                  <h4 className="mt-1 font-display text-lg font-bold text-slate-950">
                    {item.workload.name}
                  </h4>
                </div>
                <div className="text-right">
                  <p className="text-xs text-slate-500">Monthly Savings</p>
                  <p className="font-mono text-xl font-bold text-emerald-700 tabular-nums">
                    {formatUsd(item.monthlySavings)}/mo ({item.percentageReduction.toFixed(0)}%)
                  </p>
                </div>
              </div>

              <div className="mt-5 grid grid-cols-1 gap-8 lg:grid-cols-12">
                <div className="lg:col-span-5 space-y-5">
                  <div className="grid grid-cols-2 gap-4 rounded-lg bg-slate-50 p-4">
                    <div>
                      <p className="text-xs text-slate-500">Current Setup</p>
                      <p className="mt-1 text-sm font-semibold text-slate-950">
                        {item.currentModel.providerName} {item.currentModel.name}
                      </p>
                      <p className="mt-1 font-mono text-sm font-semibold text-slate-700 tabular-nums">
                        {formatUsd(item.currentMonthlyCost)}/mo
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Recommended</p>
                      <p className="mt-1 text-sm font-semibold text-indigo-700">
                        {item.recommendedModel.providerName} {item.recommendedModel.name}
                      </p>
                      <p className="mt-1 font-mono text-sm font-semibold text-indigo-700 tabular-nums">
                        {formatUsd(item.optimizedMonthlyCost)}/mo
                      </p>
                    </div>
                  </div>

                  <div className="space-y-2 text-xs leading-relaxed text-slate-600">
                    <p>
                      <span className="font-semibold text-slate-900">Why this change: </span>
                      {item.recommendationReason}
                    </p>
                    <p>
                      <span className="font-semibold text-slate-900">Trade-offs &amp; checks: </span>
                      {item.tradeOffExplanation}
                    </p>
                  </div>

                  {/* Detailed Calculation Breakdown (Clean hairline list, avoiding nested card clutter) */}
                  <div className="border-t border-slate-200 pt-4 text-xs">
                    <p className="font-semibold text-slate-900">Detailed Calculation Breakdown</p>
                    <dl className="mt-2.5 space-y-1.5">
                      <div className="flex justify-between">
                        <dt className="text-slate-500">Baseline input + output cost</dt>
                        <dd className="font-mono text-slate-900 tabular-nums">
                          {formatUsd(item.currentInputCost)} + {formatUsd(item.currentOutputCost)} ={' '}
                          {formatUsd(item.currentMonthlyCost)}
                        </dd>
                      </div>
                      <div className="flex justify-between">
                        <dt className="text-slate-500">1. Model downgrade (guaranteed)</dt>
                        <dd className="font-mono text-emerald-700 tabular-nums">
                          -{formatUsd(item.levers.modelDowngradeSavings)}
                        </dd>
                      </div>
                      <div className="flex justify-between">
                        <dt className="text-slate-500">2. Batch API ({item.workload.batchEligiblePct}% async)</dt>
                        <dd className="font-mono text-emerald-700 tabular-nums">
                          -{formatUsd(item.levers.batchPricingSavings)}
                        </dd>
                      </div>
                      <div className="flex justify-between">
                        <dt className="text-slate-500">
                          3. Prompt caching ({item.workload.repeatedPrefixPct}% prefix)
                        </dt>
                        <dd className="font-mono text-indigo-700 tabular-nums">
                          -{formatUsd(item.levers.promptCachingSavings)}
                        </dd>
                      </div>
                      <div className="flex justify-between">
                        <dt className="text-slate-500">4. Complexity routing (est. 40% real-time)</dt>
                        <dd className="font-mono text-indigo-700 tabular-nums">
                          -{formatUsd(item.levers.modelRoutingSavings)}
                        </dd>
                      </div>
                      <div className="flex justify-between border-t border-slate-200 pt-1.5 font-semibold">
                        <dt className="text-slate-900">Optimized monthly spend</dt>
                        <dd className="font-mono text-slate-950 tabular-nums">
                          {formatUsd(item.optimizedMonthlyCost)}/mo
                        </dd>
                      </div>
                      <div className="flex justify-between text-slate-500">
                        <dt>Meterline committed capacity (-20% hypothetical)</dt>
                        <dd className="font-mono tabular-nums">
                          {formatUsd(item.optimizedWithCommittedCost)}/mo
                        </dd>
                      </div>
                    </dl>
                  </div>
                </div>

                {/* Top 3 Suitable Model Alternatives */}
                <div className="lg:col-span-7">
                  <h5 className="text-xs font-semibold tracking-wide text-slate-500">
                    Top 3 Suitable Model Alternatives
                  </h5>
                  {item.topAlternatives.length === 0 ? (
                    <p className="mt-3 text-sm text-slate-600">
                      No alternative models matched your strict criteria.
                    </p>
                  ) : (
                    <div className="mt-3 overflow-x-auto rounded-lg border border-slate-200">
                      <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                        <thead className="bg-slate-50 text-slate-600">
                          <tr>
                            <th className="px-3.5 py-2.5 font-semibold">Model</th>
                            <th className="px-3.5 py-2.5 font-semibold">Tier</th>
                            <th className="px-3.5 py-2.5 text-right font-semibold">Monthly Cost</th>
                            <th className="px-3.5 py-2.5 text-right font-semibold">Delta</th>
                            <th className="px-3.5 py-2.5 font-semibold">Source</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 bg-white">
                          {item.topAlternatives.map((alt) => (
                            <tr key={alt.model.id} className="align-top hover:bg-indigo-50/30 transition-colors">
                              <td className="px-3.5 py-3">
                                <p className="font-semibold text-slate-950">
                                  {alt.model.providerName} · {alt.model.name}
                                </p>
                                <p className="mt-1 text-slate-600 leading-relaxed">
                                  {alt.tradeOffExplanation}
                                </p>
                              </td>
                              <td className="px-3.5 py-3 capitalize text-slate-600 whitespace-nowrap">
                                {alt.model.tier.replace('_', '-')}
                              </td>
                              <td className="px-3.5 py-3 text-right font-mono font-semibold text-slate-950 tabular-nums whitespace-nowrap">
                                {formatUsd(alt.monthlyCost)}
                              </td>
                              <td
                                className={`px-3.5 py-3 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${
                                  alt.monthlySavings >= 0 ? 'text-emerald-700' : 'text-slate-500'
                                }`}
                              >
                                {alt.monthlySavings >= 0
                                  ? `-${alt.savingsPct.toFixed(0)}%`
                                  : `+${Math.abs(alt.savingsPct).toFixed(0)}%`}
                              </td>
                              <td className="px-3.5 py-3 whitespace-nowrap">
                                <a
                                  href={alt.model.officialPricingUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-indigo-700 hover:underline"
                                >
                                  Rates <ExternalLink className="h-3 w-3" aria-hidden="true" />
                                </a>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          ))}
        </div>

        {/* Post-Results Report Export & Lead Capture */}
        {!isPublicReport && (
          <div id="lead-capture" className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8">
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
              <div className="lg:col-span-5">
                <p className="text-xs font-semibold tracking-wide text-indigo-700">
                  Save &amp; Export Your Report
                </p>
                <h3 className="mt-2 font-display text-xl font-bold text-slate-950">
                  Generate a shareable link &amp; summary export
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  Save your analysis to our built-in database for a permanent, anonymized shareable
                  URL and a downloadable plain-text report summary. Your email and company name stay
                  strictly private and are never shown on public report links.
                </p>
              </div>

              <div className="lg:col-span-7">
                {leadSuccess ? (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.99 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
                    className="rounded-xl border border-emerald-200 bg-emerald-50 p-5 text-sm text-emerald-950 space-y-3"
                  >
                    <p className="font-bold">Report saved locally and ready to share</p>
                    <p className="text-xs text-emerald-900">
                      Shareable public link:{' '}
                      <a
                        href={`/report/${reportId}`}
                        className="font-mono font-semibold underline"
                      >
                        {leadSuccess.shareUrl}
                      </a>
                    </p>
                    {leadSuccess.summaryText && (
                      <div className="flex flex-wrap items-center gap-3 pt-1">
                        <button
                          type="button"
                          onClick={handleDownloadSummary}
                          className="inline-flex items-center gap-2 rounded-lg bg-emerald-800 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-900 active:scale-[0.98] transition-all cursor-pointer"
                        >
                          <Download className="h-3.5 w-3.5" aria-hidden="true" />
                          Download Report Summary (.txt)
                        </button>
                        <button
                          type="button"
                          onClick={handleCopySummary}
                          className="inline-flex items-center gap-2 rounded-lg border border-emerald-300 bg-white px-4 py-2 text-xs font-semibold text-emerald-900 hover:bg-emerald-100/60 active:scale-[0.98] transition-all cursor-pointer"
                        >
                          {copiedSummary ? (
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          {copiedSummary ? 'Summary Copied' : 'Copy Summary'}
                        </button>
                      </div>
                    )}
                  </motion.div>
                ) : (
                  <form onSubmit={handleLeadSubmit} className="space-y-4">
                    {/* Honeypot field for spam protection */}
                    <div className="hidden" aria-hidden="true">
                      <label htmlFor="lead-website">Website</label>
                      <input
                        id="lead-website"
                        type="text"
                        tabIndex={-1}
                        autoComplete="off"
                        value={honeypot}
                        onChange={(e) => setHoneypot(e.target.value)}
                      />
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="lead-email"
                          className="block text-xs font-medium text-slate-700"
                        >
                          Work or Personal Email *
                        </label>
                        <input
                          id="lead-email"
                          type="email"
                          required
                          value={leadForm.email}
                          onChange={(e) => setLeadForm({ ...leadForm, email: e.target.value })}
                          placeholder="cto@company.com"
                          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/15"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="lead-company"
                          className="block text-xs font-medium text-slate-700"
                        >
                          Company Name (optional, private)
                        </label>
                        <input
                          id="lead-company"
                          type="text"
                          value={leadForm.companyName}
                          onChange={(e) =>
                            setLeadForm({ ...leadForm, companyName: e.target.value })
                          }
                          placeholder="Acme AI Inc."
                          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/15"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="lead-role"
                          className="block text-xs font-medium text-slate-700"
                        >
                          Job Role (optional)
                        </label>
                        <input
                          id="lead-role"
                          type="text"
                          value={leadForm.jobRole}
                          onChange={(e) => setLeadForm({ ...leadForm, jobRole: e.target.value })}
                          placeholder="Founder / Staff ML Engineer"
                          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/15"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="lead-spend"
                          className="block text-xs font-medium text-slate-700"
                        >
                          Monthly AI Spend Band (optional)
                        </label>
                        <select
                          id="lead-spend"
                          value={leadForm.monthlySpendBand}
                          onChange={(e) =>
                            setLeadForm({
                              ...leadForm,
                              monthlySpendBand: e.target.value as LeadCaptureInput['monthlySpendBand'],
                            })
                          }
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/15"
                        >
                          <option value="">Prefer not to say</option>
                          <option value="under_500">Under $500 / mo</option>
                          <option value="500_to_2000">$500 – $2,000 / mo</option>
                          <option value="2000_to_10000">$2,000 – $10,000 / mo</option>
                          <option value="10000_plus">$10,000+ / mo</option>
                        </select>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <input
                        id="lead-alerts"
                        type="checkbox"
                        checked={Boolean(leadForm.subscribePriceAlerts)}
                        onChange={(e) =>
                          setLeadForm({ ...leadForm, subscribePriceAlerts: e.target.checked })
                        }
                        className="h-4 w-4 rounded border-slate-300 accent-indigo-600"
                      />
                      <label htmlFor="lead-alerts" className="text-xs text-slate-600">
                        Notify me when providers drop token prices on my selected models
                      </label>
                    </div>

                    {leadError && <p className="text-xs font-medium text-rose-700">{leadError}</p>}

                    <button
                      type="submit"
                      disabled={leadSubmitting}
                      className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 active:scale-[0.98] disabled:opacity-60 transition-all cursor-pointer"
                    >
                      <Share2 className="h-4 w-4" aria-hidden="true" />
                      {leadSubmitting ? 'Saving Report...' : 'Save & Generate Report'}
                    </button>
                  </form>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
