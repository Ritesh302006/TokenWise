# Model Quality Tiers & Task Routing Justification

TokenWise classifies models into three deterministic tiers (`frontier`, `mid_tier`, `small`) grounded in public provider positioning and benchmark capabilities (SWE-bench coding, GPQA/MMLU reasoning, structured JSON extraction, and long-context retrieval).

## Tier Definitions

1. **Frontier (`frontier`)**
   - **Models:** GPT-4.1, Claude Opus 4.5, Claude Sonnet 4.5, Gemini 2.5 Pro, Mistral Large 3, DeepSeek V4 Pro, Qwen 3.8 27B (Groq LPU).
   - **Eligibility:** Selected when `qualityRequirement === 'must_stay_frontier'`. Required for complex multi-step agents and high-precision software engineering when quality cannot be traded off.

2. **Mid-Tier (`mid_tier`)**
   - **Models:** o3-mini, GPT-4.1 mini, Claude 3.7 Sonnet, Gemini 2.5 Flash, Mistral Medium 3.5, DeepSeek V4.1 Flash, GPT-OSS 120B (Groq LPU).
   - **Eligibility:** Included alongside `frontier` when `qualityRequirement === 'good_enough'`. Ideal for production customer support chat, RAG Q&A, and summarization.

3. **Small (`small`)**
   - **Models:** GPT-4o mini, Claude Haiku 4.5, Gemini 2.5 Flash-Lite, Mistral Small 4, Ministral 3 8B, DeepSeek V3 Lite, GPT-OSS 20B (Groq LPU).
   - **Eligibility:** Unlocked as primary recommendation when `qualityRequirement === 'cheapest_that_works'`, and used as the target tier for the 40% estimated complexity-routing split on interactive workloads.

## Task Alignment Guardrails

For `code_generation` and `agentic_multistep` workloads with `must_stay_frontier` or `good_enough` requirements, `isModelEligibleForTaskAndQuality()` additionally filters candidates to models explicitly suited for those tasks (`recommendedTasks`), preventing unsuitable small classification models from being recommended for complex coding pipelines.
