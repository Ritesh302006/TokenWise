# TokenWise — Stop Overpaying for AI APIs

TokenWise is a self-contained, deterministic LLM cost-optimization SaaS application that analyzes multi-provider AI API workloads, discovers lower-cost qualifying models, models prompt caching, async batch offloading, and complexity routing without double-counting, and generates anonymized shareable reports—with **zero external platform APIs or third-party credentials required**.

## Key Features

- **High-Converting Landing Experience**: Hero section with interactive savings demonstration, 6-provider comparison matrix, optimization methodology breakdown, and FAQ.
- **Multi-Provider Interactive Workload Calculator**: Supports OpenAI, Anthropic, Google Gemini, Mistral, DeepSeek, and Groq (flagship, mid-tier, and small tiers) with `localStorage` reload persistence.
- **Self-Contained Natural-Language Workload Intake**: Uses a deterministic local NLP/regex parser (`src/lib/localExtractor.ts`) on `/api/extract` with Zod validation (`src/lib/aiExtractionSchema.ts`), missing/inferred field detection, editable review form, and manual workload input.
- **Deterministic Cost Engine**: Sequential, non-overlapping optimization waterfall separating guaranteed savings (model switch + Batch API), estimated savings (prompt caching + routing), and Meterline's hypothetical 20% committed capacity discount.
- **Results Dashboard & Visualizations**: Interactive Recharts before/after and lever-breakdown charts, top 3 model alternatives with trade-offs, and business rules (`>$1,000/mo` Meterline intro, `<$50/mo` efficient configuration + price-drop alerts).
- **Shareable Public Reports & Export**: Anonymized `/report/:id` URLs with dynamic Open Graph SVG cards (`/api/og/:id.svg`), built-in `node:sqlite` storage (`.data/tokenwise.db`), and downloadable plain-text report summaries.

## Tech Stack Adaptation Note

The workspace runs **React 19 + Vite + Express (`server.ts`) + TypeScript + built-in `node:sqlite`**. All API endpoints (`/api/extract`, `/api/reports`, `/api/leads`, `/api/alerts`, `/api/og/:id.svg`), SEO routes (`/sitemap.xml`, `/robots.txt`), and dynamic Open Graph meta injection run locally in Express (`server.ts`) with zero outbound third-party API calls.

## Getting Started

1. Install dependencies:
   ```bash
   npm install
   ```
2. Start development server on port 3000:
   ```bash
   npm run dev
   ```
3. Run checks:
   ```bash
   npm run lint
   npm test
   npm run test:node
   npm run build
   ```
