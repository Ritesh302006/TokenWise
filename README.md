# TokenWise — LLM Cost Optimizer

> Find where your LLM budget goes. Compare practical alternatives. Estimate what you could save.

TokenWise is a free workload-analysis tool for developers, founders, and engineering teams that want to understand and reduce their monthly LLM API costs. It turns workload details into a transparent cost breakdown, compares suitable model and pricing options, and estimates monthly and annual savings without requiring an account.

**Live app:**  https://token-wise-virid.vercel.app/
**Demo video:** 

https://github.com/user-attachments/assets/89e4ec56-234c-48f8-98af-767729ded7e9


**Repository:** https://github.com/Ritesh302006/TokenWise

---

## Screenshots



<img width="1897" height="851" alt="Screenshot 2026-12-16 100716" src="https://github.com/user-attachments/assets/47b2c811-0310-459f-a133-99829aabbd57" />

<img width="1897" height="762" alt="Screenshot 2026-12-16 100735" src="https://github.com/user-attachments/assets/41e88db9-d54d-4a91-8671-6e7abec30c85" />

<img width="1886" height="832" alt="Screenshot 2026-12-16 100802" src="https://github.com/user-attachments/assets/e0a4f3c8-bcaa-4807-8b3e-78be1a623966" />


<img width="1903" height="847" alt="Screenshot 2026-12-16 100816" src="https://github.com/user-attachments/assets/823b2803-93eb-45ab-9dca-4308b7509f22" />


Suggested screenshots:
1. The workload form, including multiple workload lines and the plain-English intake.
2. The results dashboard, including current spend, optimized spend, annual savings, model comparisons, and the lever-contribution chart.
3. A public report page showing the shareable result and rich preview metadata.

---

## What it does

TokenWise helps a user:

1. Describe one or more LLM workloads, either with structured fields or in plain English.
2. Review and edit the extracted workload details before calculation.
3. See current estimated monthly spend based on published model prices.
4. Compare cheaper models that meet the selected quality requirement for the task type.
5. Estimate savings from model downgrade, prompt caching, batch pricing, routing, and Meterline committed capacity.
6. View a per-workload explanation and an overall monthly and annual savings estimate.
7. Save a report using an email address and share a public report URL.

No login is required. Email capture should appear only after the user has received their results.

## Who it is for

- Developers building products on LLM APIs.
- Founders monitoring AI infrastructure spend.
- Engineering leads responsible for API budgets.
- Teams using more than one LLM model or running high-volume workloads.

## Features

The assignment requires all six MVP areas below. Update the status labels to reflect what is actually implemented in this repository.

| MVP area | Expected behavior | Status |
|---|---|---|
| Workload input | Multiple workload lines; provider/model, monthly requests, input/output tokens, task type, quality requirement, repeated-prefix share, and batch-eligible share. Persist form state across reloads. | `TODO: verify` |
| Plain-English intake | Convert a natural-language description into structured workload data; validate it; show inferred values for review; fall back to manual entry on failure. | `TODO: verify` |
| Deterministic cost engine | Calculate current cost and model downgrade, caching, batch, routing, and committed-capacity scenarios without double-counting. | `TODO: verify` |
| Results page | Headline totals, per-line breakdown, top-three model comparison, and a lever-contribution chart. | `TODO: verify` |
| Lead capture and protection | Store leads in a backend, send a report email, rate-limit endpoints, limit input size, and enforce a hard daily LLM spend cap. | `TODO: verify` |
| Shareable report URL | Unique public report URL, private contact details excluded from public output, and dynamic Open Graph/Twitter preview. | `TODO: verify` |

### Workload fields

Each workload line should capture:

- Current provider and model.
- Requests per month.
- Average input tokens per request.
- Average output tokens per request.
- Task type: chat, classification/extraction, summarisation, code generation, RAG/Q&A, or agentic/multi-step.
- Quality requirement: must stay frontier, good enough is fine, or cheapest that works.
- Share of input that is a repeated prefix.
- Share of requests that can wait up to 24 hours.

The form should support several lines in one workload and preserve entered values after a page reload.

### Optimization methods

The cost engine should evaluate the following levers:

- **Model downgrade:** Find the least expensive candidates that satisfy the selected quality tier for the workload's task type.
- **Prompt caching:** Estimate the effect of caching repeated input prefixes using provider-specific cache write/read prices.
- **Batch pricing:** Apply batch pricing only to the portion of requests that can wait up to 24 hours.
- **Routing:** Estimate a documented split in which easier requests use a smaller model and the remaining requests stay on the current model.
- **Committed capacity:** Show the additional effect of Meterline's assumed flat 20% discount on list price.

The engine must state the order in which levers are applied and avoid stacking incompatible savings. For example, it must not claim caching savings on a workload after recommending that the original model be replaced unless the cache pricing and recommendation are recalculated for the replacement model.

All cost calculations and recommendations are deterministic code. The LLM is used only for plain-English workload extraction.

---

## Quick start

### Prerequisites

- Node.js LTS.
- npm (or the package manager used by this repository).
- A GitHub account for cloning the repository.
- API credentials for the integrations enabled in your deployment.

### Install and run locally

```bash
git clone https://github.com/<YOUR_GITHUB_USERNAME>/<YOUR_REPOSITORY>.git
cd <YOUR_PROJECT_DIRECTORY>
npm install
```

Create a local environment file:

```bash
cp .env.example .env.local
```

Fill in the variables required by the application, then start the development server:

```bash
npm run dev
```

Open the local URL printed by the development server (commonly `http://localhost:3000`).

> If this repository uses a different package manager, framework, or script name, replace the commands above with the actual commands from `package.json`.

### Useful scripts

Confirm the actual script names in `package.json` and keep this table in sync.

| Command | Purpose |
|---|---|
| `npm run dev` | Start the local development server. |
| `npm run build` | Create a production build. |
| `npm run lint` | Run lint checks. |
| `npm run typecheck` | Run TypeScript checks, if configured. |
| `npm test` | Run automated tests, if configured. |

---

## Environment variables

Copy `.env.example` to `.env.local`. Document only variables that the application actually uses. The names below are examples to adapt to the implementation.

| Variable | Purpose | Required |
|---|---|---|
| `GEMINI_API_KEY` | Server-side key for the plain-English workload extraction feature, if Gemini is used. | If AI intake is enabled |
| `SUPABASE_URL` | Supabase project URL, if Supabase is used. | If Supabase is used |
| `SUPABASE_ANON_KEY` | Public/anonymous Supabase key, if required by the app. | If Supabase is used |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only privileged database key, if required. Never expose this in browser code. | If server-side admin operations are used |
| `RESEND_API_KEY` | Transactional email provider key, if Resend is used. | If email delivery is enabled |
| `NEXT_PUBLIC_APP_URL` | Canonical deployed application URL, if required by the framework. | If used by the app |

**Security:** Never commit `.env.local`, API keys, service-role keys, or other secrets. LLM requests must run through a server-side route or serverless function, not directly from the browser.

---

## Cost methodology

For each workload line, the basic list-price estimate is:

```text
input cost  = input tokens / 1,000,000 × input price per 1M tokens
output cost = output tokens / 1,000,000 × output price per 1M tokens
monthly cost = (input cost + output cost) × monthly requests
```

The actual implementation must account for provider-specific pricing rules, cached-token prices, batch eligibility, and the assumptions used for routing and committed capacity.

The results should make clear:

- Which pricing source and price-check date were used.
- Which model and quality tier were selected.
- Which assumptions were inferred or supplied by the user.
- The order in which optimization levers were applied.
- Which savings are estimates rather than guaranteed provider charges.

Every model price must be traceable to an official provider pricing page documented in `PRICING_SOURCES.md`. Model quality-tier placements should be supported by benchmark, leaderboard, or provider-documentation sources in `MODEL_TIERS.md`.

---

## Architecture

The detailed system diagram, component responsibilities, data flow, stack rationale, cost/latency controls, and scale-up plan are documented separately:

**[Read ARCHITECTURE.md](./ARCHITECTURE.md)**

The intended high-level flow is:

```mermaid
flowchart TD
    A[Visitor] --> B[Workload form]
    B --> C{Input method}
    C -->|Plain English| D[Server-side LLM intake]
    C -->|Manual| E[Manual workload fields]
    D --> F[Schema validation]
    F --> G[Review and edit]
    E --> G
    G --> H[Deterministic cost engine]
    H --> I[Model and pricing reference data]
    I --> J[Results dashboard]
    J --> K[Email capture after results]
    K --> L[Backend storage and report email]
    J --> M[Unique public report URL]
    M --> N[Open Graph and X/Twitter preview]
```

This diagram describes the product flow; the exact implementation and technology choices should be confirmed in `ARCHITECTURE.md`.

---

## Decisions

Document the actual decisions made in this project. The five entries below are suggested decision areas; edit them so they accurately describe the implementation and the reasoning behind it.

1. **LLM only for intake, not arithmetic.** Natural-language parsing benefits from an LLM, but pricing calculations must be reproducible. Therefore, validate the model's structured output and perform all cost calculations in deterministic code.
2. **Review before calculation.** AI-extracted values can be incomplete or inferred. Showing the extracted fields for user review reduces the risk of presenting misleading cost estimates.
3. **Manual fallback when AI is unavailable.** The core tool should remain usable if the LLM times out, returns invalid data, or the daily usage cap is reached. The manual workload form provides that fallback.
4. **Email after value is delivered.** Visitors should see their analysis before being asked for contact details. This reduces friction and follows the assignment's no-login requirement.
5. **Transparent assumptions and non-stacked savings.** Optimization levers can interact. The engine should document its order of operations and assumptions rather than adding independent savings percentages that cannot all be achieved together.

---

## Testing

Run the test suite with the command configured in `package.json` (for example, `npm test`).

The assignment requires at least eight automated tests, including:

- At least five cost-engine tests.
- At least one test proving that interacting levers are not double-counted.
- At least two tests for validating LLM output.

See **[TESTS.md](./TESTS.md)** for the test inventory, coverage, and exact commands.

---

## Reliability, limits, and abuse protection

The deployed application should document and enforce:

- Per-IP rate limits on the lead-capture form and LLM intake endpoint.
- A maximum plain-English input length.
- A hard daily spend cap of **$5/day** on the LLM API key.
- A clear fallback to manual entry when the LLM cap is reached or the service is unavailable.
- Server-side secret handling and appropriate database access controls.

The exact rate-limit values, input limit, cap implementation, and behavior at the limit should be described in the implementation and architecture documentation.

---

## Deployment

This project can be deployed to a supported hosting platform such as Vercel, Netlify, Cloudflare Pages, Render, or Fly.io, provided the chosen platform supports the application's framework and server-side functionality.

General deployment checklist:

1. Push the project to its public GitHub repository.
2. Import the repository into the hosting provider.
3. Configure the production environment variables.
4. Configure the production database and email integration, if used.
5. Deploy and verify the live URL.
6. Test workload entry, AI failure fallback, cost calculations, lead capture, report email, and public report sharing.
7. Run Lighthouse against the deployed mobile experience. Assignment targets: Performance **85+**, Accessibility **90+**, and Best Practices **90+**.

**Production URL:** [Add deployed URL]

---

## Related submission documents

The assignment requires the following Markdown files at the repository root. Keep each file truthful and consistent with the code and Git history.

### Engineering

- [`ARCHITECTURE.md`](./ARCHITECTURE.md) — system diagram, data flow, stack rationale, LLM cost/latency bounds, and scale plan.
- [`BUILD_LOG.md`](./BUILD_LOG.md) — one honest entry for each of the six assignment days, using the required format.
- [`RETRO.md`](./RETRO.md) — answers to all five reflection questions.
- [`TESTS.md`](./TESTS.md) — automated test inventory and run instructions.
- [`PRICING_SOURCES.md`](./PRICING_SOURCES.md) — official pricing URLs and dates checked for every price used.
- [`MODEL_TIERS.md`](./MODEL_TIERS.md) — task-specific quality tiers, evidence, and judgment calls.
- [`PROMPTS.md`](./PROMPTS.md) — full intake prompts, output schema, prompt rationale, and failed approaches.

### Product and business

- [`GTM.md`](./GTM.md) — target user, trigger moment, communities, first-100-user plan, distribution, and week-one metrics.
- [`UNIT_ECONOMICS.md`](./UNIT_ECONOMICS.md) — assumptions, acquisition costs, conversion math, and path to $1M ARR.
- [`CUSTOMER_CONVERSATIONS.md`](./CUSTOMER_CONVERSATIONS.md) — notes from three real conversations with people who pay for LLM APIs. Do not invent interviews or quotes.
- [`LANDING_COPY.md`](./LANDING_COPY.md) — landing-page headline, subheadline, CTA, labeled mock social proof, and FAQ.
- [`METRICS.md`](./METRICS.md) — North Star metric, input metrics, instrumentation, and decision thresholds.

Also required by the assignment:

- `.github/workflows/ci.yml` — CI workflow running lint, type-check, and tests on pushes to `main`.

---

## Contributing

This repository is currently being developed as an internship assignment. If you would like to suggest an improvement, report a bug, or discuss an idea, open a GitHub issue with steps to reproduce and relevant context.

Before submitting a pull request:

1. Keep changes focused and explain the reason for the change.
2. Run linting, type checks, and automated tests.
3. Do not include secrets, private customer data, or fabricated research.
4. Update the relevant documentation when behavior or assumptions change.

---

## License

[Add the license selected for this repository. Do not claim an open-source license until a license file has been added.]

---

**TokenWise — make every token count.**

