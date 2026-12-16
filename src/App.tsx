import { MotionConfig } from 'motion/react';
import { useEffect, useState } from 'react';
import { Footer } from './components/Footer';
import {
  ComparisonAndFaqSection,
  HeroSection,
  HowItWorksSection,
  SupportedProvidersSection,
} from './components/LandingSections';
import { DocsPage, PrivacyPage, TermsPage } from './components/LegalAndDocsPages';
import { Navbar } from './components/Navbar';
import { PublicReportView } from './components/PublicReportView';
import { ResultsDashboard } from './components/ResultsDashboard';
import { WorkloadCalculator, createBlankWorkload } from './components/WorkloadCalculator';
import { analyzePortfolio } from './lib/costEngine';
import type { PortfolioAnalysis, WorkloadInput } from './types/tokenwise';

const STORAGE_KEY = 'tokenwise_workloads_v1';

const DEMO_PORTFOLIO: WorkloadInput[] = [
  {
    id: 'demo-1',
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
  {
    id: 'demo-2',
    name: 'Nightly Contract Extraction',
    provider: 'anthropic',
    modelId: 'anthropic-claude-sonnet',
    monthlyRequests: 120_000,
    avgInputTokens: 3_500,
    avgOutputTokens: 400,
    taskType: 'classification_extraction',
    qualityRequirement: 'cheapest_that_works',
    repeatedPrefixPct: 45,
    batchEligiblePct: 85,
  },
  {
    id: 'demo-3',
    name: 'PR Code Review Agent',
    provider: 'anthropic',
    modelId: 'anthropic-claude-opus',
    monthlyRequests: 25_000,
    avgInputTokens: 6_000,
    avgOutputTokens: 900,
    taskType: 'code_generation',
    qualityRequirement: 'must_stay_frontier',
    repeatedPrefixPct: 50,
    batchEligiblePct: 10,
  },
];

function loadSavedWorkloads(): WorkloadInput[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return [createBlankWorkload(1)];
    }
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed;
    }
  } catch {
    // Ignore storage errors
  }
  return [createBlankWorkload(1)];
}

export default function App() {
  const [pathname, setPathname] = useState<string>(() => window.location.pathname || '/');
  const [workloads, setWorkloads] = useState<WorkloadInput[]>(() => loadSavedWorkloads());
  const [analysis, setAnalysis] = useState<PortfolioAnalysis | null>(null);

  useEffect(() => {
    const handlePop = () => setPathname(window.location.pathname || '/');
    window.addEventListener('popstate', handlePop);
    return () => window.removeEventListener('popstate', handlePop);
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(workloads));
    } catch {
      // Ignore storage quota errors
    }
  }, [workloads]);

  const navigate = (path: string, sectionId?: string) => {
    if (window.location.pathname !== path) {
      window.history.pushState({}, '', path);
      setPathname(path);
    }
    if (sectionId) {
      window.setTimeout(() => {
        const el = document.getElementById(sectionId);
        el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleRunAnalysis = (validated: WorkloadInput[]) => {
    const result = analyzePortfolio(validated);
    setAnalysis(result);
    window.setTimeout(() => {
      document
        .getElementById('results-dashboard')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const handleLoadScenario = (scenarioWorkload: WorkloadInput) => {
    const next = [{ ...scenarioWorkload, id: `workload-${Date.now()}` }];
    setWorkloads(next);
    const result = analyzePortfolio(next);
    setAnalysis(result);
    navigate('/', 'calculator');
  };

  const handleLoadDemoPortfolio = () => {
    setWorkloads(DEMO_PORTFOLIO);
    const result = analyzePortfolio(DEMO_PORTFOLIO);
    setAnalysis(result);
    window.setTimeout(() => {
      document
        .getElementById('results-dashboard')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const reportMatch = pathname.match(/^\/report\/([a-zA-Z0-9_-]{4,32})$/);

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 selection:bg-indigo-100 selection:text-indigo-950">
        <Navbar onNavigate={navigate} currentPath={pathname} />

        <div className="flex-1">
          {reportMatch ? (
            <PublicReportView
              reportId={reportMatch[1]}
              onNavigateHome={() => navigate('/', 'calculator')}
            />
          ) : pathname === '/docs' ? (
            <DocsPage onBack={() => navigate('/', 'calculator')} />
          ) : pathname === '/privacy' ? (
            <PrivacyPage onBack={() => navigate('/')} />
          ) : pathname === '/terms' ? (
            <TermsPage onBack={() => navigate('/')} />
          ) : (
            <main>
              <HeroSection
                onStartCalculator={() => navigate('/', 'calculator')}
                onLoadScenario={handleLoadScenario}
              />
              <WorkloadCalculator
                workloads={workloads}
                onChangeWorkloads={setWorkloads}
                onRunAnalysis={handleRunAnalysis}
                onLoadDemoPortfolio={handleLoadDemoPortfolio}
              />
              {analysis && <ResultsDashboard analysis={analysis} />}
              <SupportedProvidersSection />
              <HowItWorksSection />
              <ComparisonAndFaqSection />
            </main>
          )}
        </div>

        <Footer onNavigate={navigate} />
      </div>
    </MotionConfig>
  );
}
