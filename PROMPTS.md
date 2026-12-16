# Natural-Language Extraction Specification

TokenWise parses plain-English workload descriptions deterministically on-device in `src/lib/localExtractor.ts` and validates the output with `ExtractedWorkloadSchema` (`src/lib/aiExtractionSchema.ts`). No external LLM API keys or outbound API calls are required.

## 1. Local Workload Extraction Rules

- **Purpose:** Convert a founder or engineer's plain-English description of their AI API workload into a validated JSON object matching `ExtractedWorkloadSchema` (`src/types/tokenwise.ts`).
- **Safety & Determinism Rule:** Extraction never performs cost math or invents token prices. All monetary calculations are performed deterministically in `src/lib/costEngine.ts`.

### Supported Patterns & Normalization

1. **Provider & Model Aliases:** Matches flagship, mid-tier, and small models across OpenAI, Anthropic, Google Gemini, Mistral, DeepSeek, and Groq (e.g., `GPT-4.1`, `Sonnet 4.5`, `Gemini Flash`, `DeepSeek V3`, `Llama 3.3 70B`).
2. **Volume Parsing:** Supports comma-separated counts, `k` / `m` suffixes, and daily-to-monthly scaling (`requests/day` × 30).
3. **Token Parsing:** Extracts input/prompt and output/completion token estimates (with `k` suffix support).
4. **Optimization Signals:** Detects repeated system-prompt/prefix percentages (`caching` / `repeated prefix`) and async `batch` eligibility percentages.
5. **Task & Quality Classification:** Maps context keywords to the 6 `TaskType` enums and 3 `QualityRequirement` tiers, recording any defaulted fields in `missingFields` and heuristic selections in `inferredFields`.
6. **Review Before Calculation:** All extracted values populate an editable confirmation card before entering the calculator.
