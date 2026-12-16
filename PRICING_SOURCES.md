# Pricing Sources & Verification Record

All pricing figures in `src/data/pricingCatalog.ts` were verified against official provider documentation on **2026-12-15**.

| Provider | Official Pricing URL | Models Covered | Prompt Caching & Batch Rules Verified |
| :--- | :--- | :--- | :--- |
| **OpenAI** | https://openai.com/api/pricing/ | GPT-4.1 ($2.00/$8.00), o3-mini ($1.10/$4.40), GPT-4.1 mini ($0.40/$1.60), GPT-4o mini ($0.15/$0.60) | Automatic prefix cache (>1,024 tokens, 50–75% read discount); Batch API 50% off standard rates. |
| **Anthropic** | https://www.anthropic.com/pricing | Claude Opus 4.5 ($4.00/$20.00), Claude Sonnet 4.5 ($2.00/$10.00), Claude 3.7 Sonnet ($1.50/$7.50), Claude Haiku 4.5 ($0.25/$1.25) | 5-min cache write 1.25x, cache read 0.1x (90% off); Batch API 50% off. |
| **Google Gemini** | https://ai.google.dev/gemini-api/docs/pricing | Gemini 2.5 Pro ($1.25/$10.00), Gemini 2.5 Flash ($0.30/$2.50), Gemini 2.5 Flash-Lite ($0.10/$0.40) | Context caching 90% read discount (>=4,096 tokens); Batch API 50% off. |
| **Mistral** | https://mistral.ai/technology/#pricing | Mistral Large 3 ($0.50/$1.50), Mistral Medium 3.5 ($1.50/$7.50), Mistral Small 4 ($0.15/$0.60), Ministral 3 8B ($0.10/$0.10) | Cached input ~10% of base input on Large/Medium/Small; Batch API 50% off. |
| **DeepSeek** | https://api-docs.deepseek.com/quick_start/pricing | DeepSeek V4 Pro ($1.32/$3.96), DeepSeek V4.1 Flash ($0.30/$1.20), DeepSeek V3 Lite ($0.14/$0.28) | Automatic context cache hits ($0.006–$0.044/1M) and 50% off-peak / async discount. |
| **Groq** | https://groq.com/pricing/ | Qwen 3.8 27B ($0.80/$4.00), GPT-OSS 120B ($0.15/$0.60), GPT-OSS 20B ($0.075/$0.30) | 50% cached input discount on GPT-OSS lines; 50% Groq Batch API discount. |

> Note: Provider rate cards change frequently. Re-verify `src/data/pricingCatalog.ts` periodically and update `PRICING_VERIFIED_DATE` accordingly.
