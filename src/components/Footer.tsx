import { PRICING_VERIFIED_DATE } from '../data/pricingCatalog';

interface FooterProps {
  onNavigate: (path: string, sectionId?: string) => void;
}

export function Footer({ onNavigate }: FooterProps) {
  return (
    <footer className="bg-[#080d1a] text-slate-300 border-t border-slate-800/80">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-8 border-b border-slate-800 pb-8 md:flex-row md:items-center">
          <div>
            <p className="font-display text-lg font-bold text-white">TokenWise</p>
            <p className="mt-1 text-xs text-slate-400">
              Stop Overpaying for AI APIs · Official pricing verified {PRICING_VERIFIED_DATE}
            </p>
          </div>

          <nav aria-label="Footer links" className="flex flex-wrap items-center gap-6 text-xs font-medium">
            <a
              href="/docs"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/docs');
              }}
              className="hover:text-white transition-colors"
            >
              Documentation & Methodology
            </a>
            <a
              href="/privacy"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/privacy');
              }}
              className="hover:text-white transition-colors"
            >
              Privacy Policy
            </a>
            <a
              href="/terms"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/terms');
              }}
              className="hover:text-white transition-colors"
            >
              Terms of Service
            </a>
            <a
              href="/sitemap.xml"
              className="hover:text-white transition-colors"
            >
              Sitemap
            </a>
          </nav>
        </div>

        <p className="mt-6 text-xs text-slate-500">
          © {new Date().getFullYear()} TokenWise. Deterministic LLM FinOps Calculator.
        </p>
      </div>
    </footer>
  );
}
