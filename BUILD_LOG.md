# Build Log

## Entry 1 — 2026-12-15 (Phase 1: Repository Audit & Architecture Setup)
- **Completed:** Audited initial Vite + React + Express repository structure, installed `zod`, `recharts`, and `vitest`, generated bespoke visual assets, configured SEO metadata in `index.html`, and drafted `.env.example`.
- **Decisions:** Adapted the full-stack architecture to run Express (`server.ts`) with Vite middleware on port 3000 so API routes, dynamic Open Graph meta injection, and React SPA views coexist cleanly.
- **Next:** Implement the verified 6-provider pricing catalog and deterministic cost engine.

## Entry 2 — 2026-12-15 (Phase 2: Pricing Catalog & Deterministic Cost Engine)
- **Completed:** Built `src/data/pricingCatalog.ts` covering 21 models across OpenAI, Anthropic, Google Gemini, Mistral, DeepSeek, and Groq (flagship, mid-tier, and small tiers), and implemented `src/lib/costEngine.ts`.
- **Decisions:** Partitioned monthly traffic into disjoint batch-eligible and real-time buckets after model downgrade so batch discounts, prompt caching, and complexity routing never double-count the same token dollar.
- **Next:** Build Express API routes, local persistence, and extraction.

## Entry 3 — 2026-12-15 (Phase 3: Self-Contained Backend, SQLite Storage & Local Extractor)
- **Completed:** Implemented `server.ts`, `src/lib/localExtractor.ts`, `src/server/security.ts` (IP rate limits), `src/server/storage.ts` (Node built-in `node:sqlite`), and `src/server/emailService.ts` (formatted `.txt` report summary export).
- **Decisions:** Kept the entire backend 100% self-contained with zero external platform APIs or third-party credentials, storing reports, workloads, leads, and price-drop alerts in `.data/tokenwise.db`.
- **Next:** Build the landing page, interactive workload calculator, and results dashboard.

## Entry 4 — 2026-12-15 (Phase 4: Landing Page & Interactive Workload Calculator)
- **Completed:** Created `Navbar.tsx`, `LandingSections.tsx` (hero with animated live demo, 6-provider cards, 4-step methodology, comparison table, FAQ), and `WorkloadCalculator.tsx` (natural-language intake + editable review + manual fallback + `localStorage` persistence).
- **Decisions:** Enforced strict tabular figures (`tabular-nums`), accessible native controls, and immediate editable confirmation before running calculations.
- **Next:** Build the results dashboard, Recharts visualizations, public report view, and legal/methodology pages.

## Entry 5 — 2026-12-15 (Phase 5: Results Dashboard, Public Reports & Documentation)
- **Completed:** Built `ResultsDashboard.tsx` (5-KPI strip, Meterline `>$1,000/mo` and efficient `<$50/mo` + price-alert banners, two Recharts bar charts, top-3 alternatives, and post-results report save/download), `PublicReportView.tsx`, `LegalAndDocsPages.tsx`, and `/api/og/:id.svg`.
- **Decisions:** Delayed lead capture strictly until after results are rendered and excluded all PII from public report endpoints and OG SVG cards.
- **Next:** Run automated Vitest/node tests, TypeScript checks, CI workflow setup, and live browser verification.

## Entry 6 — 2026-12-15 (Phase 6: Automated Testing, CI/CD & Browser Verification)
- **Completed:** Wrote 12 Vitest tests (`costEngine.test.ts`, `aiValidation.test.ts`) and 2 `node:test` sanity tests, configured `.github/workflows/ci.yml`, authored all 13 root documentation files, and verified the running application end-to-end in headless Chromium (`playwright-cli`).
- **Decisions:** Kept placeholder markers in `CUSTOMER_CONVERSATIONS.md`, `METRICS.md`, and `RETRO.md` where real user interview notes, production analytics, or post-launch outcomes must be supplied by the developer.
- **Next:** Ready for deployment with zero external API dependencies.
