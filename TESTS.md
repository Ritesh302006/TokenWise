# Automated Testing Report

## Test Suites

1. **Cost Engine Suite (`src/lib/costEngine.test.ts` — 8 tests via Vitest)**
   - Baseline monthly input and output token arithmetic (`GPT-4.1` 40K req/mo verification).
   - Zero monthly requests edge case (no `NaN` or negative values).
   - Unknown/missing model pricing ID throws descriptive error.
   - Quality requirement enforcement (`must_stay_frontier` vs `cheapest_that_works`).
   - Top-3 suitable model alternatives sorted by monthly cost.
   - Anti-double-counting verification across 100% batch + 100% cached prefix overlap and partial 50/80 splits.
   - Business rules verification (`>$1,000/mo` introduces Meterline + 20% hypothetical committed capacity; `<$50/mo` triggers already-efficient notice).
   - Invalid workload rejection via `WorkloadInputSchema`.

2. **Extraction & Validation Suite (`src/lib/aiValidation.test.ts` — 4 tests via Vitest)**
   - Valid JSON extraction normalization with inferred/missing field detection.
   - Rejection of malformed extraction payloads via `ExtractedWorkloadSchema`.
   - Fuzzy model matching and safe fallback defaults for null fields.
   - End-to-end deterministic local extraction (`extractWorkloadLocally`) on natural-language prompts.

3. **Node Native Sanity Suite (`src/lib/core.node.test.ts` — 2 tests via `tsx --test`)**
   - Deterministic portfolio analysis and schema rejection checks.

## Execution Commands

```bash
npm run lint
npm test
npm run test:node
```
