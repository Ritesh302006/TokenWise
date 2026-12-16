import { Menu, X } from 'lucide-react';
import { AnimatePresence, motion, useScroll, useSpring } from 'motion/react';
import { useEffect, useState } from 'react';
import { EASE_OUT_EXPO, MagneticButton } from './MotionPrimitives';

interface NavbarProps {
  onNavigate: (path: string, sectionId?: string) => void;
  currentPath: string;
}

const SECTION_LINKS = [
  { id: 'how-it-works', label: 'How It Works', href: '#how-it-works' },
  { id: 'providers', label: 'Providers', href: '#providers' },
  { id: 'comparison', label: 'Model Pricing', href: '#comparison' },
  { id: 'faq', label: 'FAQ', href: '#faq' },
];

export function Navbar({ onNavigate, currentPath }: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [activeSection, setActiveSection] = useState<string | null>(null);
  const { scrollYProgress } = useScroll();
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 220,
    damping: 30,
    restDelta: 0.001,
  });

  useEffect(() => {
    if (currentPath !== '/') {
      setActiveSection(null);
      return;
    }

    const targets = SECTION_LINKS.map((s) => document.getElementById(s.id)).filter(
      Boolean
    ) as HTMLElement[];
    if (targets.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible.length > 0) {
          setActiveSection(visible[0].target.id);
        }
      },
      { threshold: [0.2, 0.45], rootMargin: '-18% 0px -45% 0px' }
    );

    targets.forEach((t) => observer.observe(t));
    return () => observer.disconnect();
  }, [currentPath]);

  const handleLink = (path: string, sectionId?: string) => {
    setMobileOpen(false);
    onNavigate(path, sectionId);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/92 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-4 py-3.5 sm:px-6 lg:px-8">
        {/* Zone 1: Single-element Brand Wordmark */}
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            handleLink('/');
          }}
          className="font-display text-xl font-bold tracking-tight text-slate-950 whitespace-nowrap shrink-0 transition-colors hover:text-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-indigo-600"
        >
          TokenWise
        </a>

        {/* Zone 2: 5 concise single-line navigation links */}
        <nav
          aria-label="Main navigation"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600"
        >
          {SECTION_LINKS.map((item) => {
            const isActive = currentPath === '/' && activeSection === item.id;
            return (
              <a
                key={item.id}
                href={item.href}
                onClick={(e) => {
                  e.preventDefault();
                  handleLink('/', item.id);
                }}
                className={`relative py-1 transition-colors whitespace-nowrap shrink-0 hover:text-slate-950 ${
                  isActive ? 'text-indigo-700 font-semibold' : ''
                }`}
              >
                {item.label}
                {isActive && (
                  <motion.span
                    layoutId="nav-active-underline"
                    transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
                    className="absolute inset-x-0 -bottom-0.5 h-0.5 rounded-full bg-indigo-600"
                  />
                )}
              </a>
            );
          })}
          <a
            href="/docs"
            onClick={(e) => {
              e.preventDefault();
              handleLink('/docs');
            }}
            className={`relative py-1 transition-colors whitespace-nowrap shrink-0 hover:text-slate-950 ${
              currentPath === '/docs' ? 'text-indigo-700 font-semibold' : ''
            }`}
          >
            Methodology
            {currentPath === '/docs' && (
              <motion.span
                layoutId="nav-active-underline"
                transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
                className="absolute inset-x-0 -bottom-0.5 h-0.5 rounded-full bg-indigo-600"
              />
            )}
          </a>
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center gap-3 shrink-0">
          <MagneticButton
            type="button"
            onClick={() => handleLink('/', 'calculator')}
            className="hidden sm:inline-flex items-center justify-center rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-indigo-700 transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 cursor-pointer"
          >
            Analyze My AI Costs
          </MagneticButton>

          <button
            type="button"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((prev) => !prev)}
            className="md:hidden inline-flex items-center justify-center rounded-lg border border-slate-200 p-2 text-slate-700 hover:bg-slate-100 active:scale-[0.97] transition-all min-h-[44px] min-w-[44px] cursor-pointer"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Scroll progression bar (compositor scaleX only) */}
      <motion.div
        aria-hidden="true"
        style={{ scaleX: smoothProgress, transformOrigin: '0% 50%' }}
        className="h-[2px] w-full bg-gradient-to-r from-indigo-600 via-sky-500 to-emerald-500"
      />

      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.16, ease: EASE_OUT_EXPO }}
            className="md:hidden border-t border-slate-200 bg-white px-4 py-4 space-y-1.5 shadow-lg"
          >
            {SECTION_LINKS.map((item) => (
              <a
                key={item.id}
                href={item.href}
                onClick={(e) => {
                  e.preventDefault();
                  handleLink('/', item.id);
                }}
                className="block rounded-lg px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-indigo-50/60 hover:text-indigo-950 transition-colors"
              >
                {item.label}
              </a>
            ))}
            <a
              href="/docs"
              onClick={(e) => {
                e.preventDefault();
                handleLink('/docs');
              }}
              className="block rounded-lg px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-indigo-50/60 hover:text-indigo-950 transition-colors"
            >
              Methodology
            </a>
            <button
              type="button"
              onClick={() => handleLink('/', 'calculator')}
              className="mt-2 w-full rounded-lg bg-indigo-600 px-4 py-3 text-sm font-semibold text-white hover:bg-indigo-700 active:scale-[0.98] transition-all cursor-pointer min-h-[44px]"
            >
              Analyze My AI Costs
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
