import { ArrowLeft } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { SavedReportPublic } from '../types/tokenwise';
import { ResultsDashboard } from './ResultsDashboard';

interface PublicReportViewProps {
  reportId: string;
  onNavigateHome: () => void;
}

export function PublicReportView({ reportId, onNavigateHome }: PublicReportViewProps) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<SavedReportPublic | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    fetch(`/api/reports/${encodeURIComponent(reportId)}`)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data?.error || 'Report not found.');
        }
        if (active) {
          setReport(data.report);
          if (data.report?.analysis) {
            const monthly = data.report.analysis.totalMonthlySavings.toFixed(0);
            const pct = data.report.analysis.totalPercentageReduction.toFixed(0);
            document.title = `Save $${monthly}/mo (${pct}% off) — TokenWise AI Cost Report`;
          }
        }
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to load shared report.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [reportId]);

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 space-y-8">
        <div className="h-8 w-64 rounded-lg bg-slate-200/80 animate-pulse" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-28 rounded-xl border border-slate-200 bg-white p-5">
              <div className="h-3 w-24 rounded bg-slate-200 animate-pulse" />
              <div className="mt-4 h-7 w-20 rounded bg-slate-200 animate-pulse" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (error || !report) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-20 text-center">
        <h1 className="font-display text-2xl font-bold text-slate-950">Report Unavailable</h1>
        <p className="mt-2 text-sm text-slate-600">{error || 'This report link could not be found.'}</p>
        <button
          type="button"
          onClick={onNavigateHome}
          className="mt-6 inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 active:scale-[0.98] transition-all cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Run a New Cost Analysis
        </button>
      </div>
    );
  }

  return (
    <div>
      <div className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6 lg:px-8">
          <div className="text-xs text-slate-600">
            Anonymized Public Report <span className="font-mono font-semibold text-slate-900">#{report.id}</span> ·
            Generated {new Date(report.createdAt).toLocaleDateString()} · Personal contact data is
            never exposed.
          </div>
          <button
            type="button"
            onClick={onNavigateHome}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 active:scale-[0.98] transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            Analyze Your Own Workloads
          </button>
        </div>
      </div>

      <ResultsDashboard analysis={report.analysis} isPublicReport existingReportId={report.id} />
    </div>
  );
}
