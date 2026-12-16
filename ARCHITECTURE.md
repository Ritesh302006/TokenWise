# Architecture Overview

## System Boundaries

1. **Client SPA (`src/`)**:
   - `src/App.tsx`: Client-side router (`/`, `/report/:id`, `/docs`, `/privacy`, `/terms`), `localStorage` persistence (`tokenwise_workloads_v1`), and state orchestration.
   - `src/components/LandingSections.tsx`: Hero with live animated scenario switcher, 6-provider catalog overview, 4-step methodology, deterministic comparison table, and FAQ.
   - `src/components/WorkloadCalculator.tsx`: Natural-language intake (`POST /api/extract`), editable extraction confirmation preview, manual fallback, and multi-line workload editor.
   - `src/components/ResultsDashboard.tsx`: 5-KPI summary, Meterline (`>$1,000/mo`) and efficiency (`<$50/mo`) business rule banners, Recharts visualizations, per-workload calculation breakdowns, top-3 alternatives, and post-results report export & lead capture.
   - `src/components/PublicReportView.tsx`: Read-only anonymized report renderer fetching `GET /api/reports/:id`.

2. **Deterministic Domain Engine (`src/lib/`, `src/data/`)**:
   - `src/data/pricingCatalog.ts`: 21 verified models across 6 providers with official pricing URLs, verification date (`2026-12-15`), cache read/write rates, minimum prefix token thresholds, and batch discount percentages.
   - `src/lib/costEngine.ts`: Pure TypeScript calculation functions implementing the anti-double-counting waterfall.
   - `src/lib/localExtractor.ts`: Deterministic local natural-language workload extractor supporting model/provider aliases, `k`/`m`/daily volume parsing, token counts, caching/batch percentages, task types, and quality tiers without external LLM APIs.
   - `src/lib/aiExtractionSchema.ts`: Zod schema validation and fuzzy model resolution for extracted workload payloads.

3. **Self-Contained Express API & Storage Layer (`server.ts`, `src/server/`)**:
   - `src/server/security.ts`: IP-based sliding-window rate limiters and HTML escaping.
   - `src/server/storage.ts`: Built-in `node:sqlite` (`DatabaseSync`) persistence storing `reports`, `workloads`, `leads`, and `price_alert_subscriptions` in `.data/tokenwise.db` with parameterized SQL queries.
   - `src/server/emailService.ts`: Built-in formatted plain-text report summary builder (`buildFormattedReportSummary`) for instant `.txt` downloads without third-party email providers.

## Security & Privacy Guarantees

- Zero external platform API keys or outbound third-party calls are used anywhere in the runtime stack.
- Public `/api/reports/:id` and `/api/og/:id.svg` endpoints read only anonymized report summaries and never expose emails, company names, or job roles.
