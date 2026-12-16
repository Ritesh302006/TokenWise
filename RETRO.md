# Retrospective

## What Worked Well
1. **Disjoint Waterfall Cost Engine**: Separating batch-eligible and real-time traffic into non-overlapping buckets eliminated double-counting edge cases and made every lever strictly verifiable in unit tests.
2. **Schema-First Local Extraction**: Pairing deterministic NLP/regex extraction (`src/lib/localExtractor.ts`) with Zod normalization and a review-before-add card delivers instant natural-language intake with zero external API keys.
3. **Self-Contained Persistence**: Using Node's built-in `node:sqlite` (`DatabaseSync`) and downloadable plain-text report summaries lets every feature—including `/report/:id` sharing, Open Graph SVG cards, and lead capture—work out-of-the-box with zero third-party platform setup.

## Challenges & Trade-Offs
- **Framework Adaptation**: The workspace template uses Vite + React + Express rather than Next.js App Router, so SSR dynamic Open Graph tags and API routes were implemented in `server.ts` rather than Next.js route handlers.
- **Zero-External-API Trade-Off**: Replacing outbound LLM extraction and third-party cloud services with local deterministic parsing and `node:sqlite` eliminates credential friction and variable API costs, while requiring regex/alias updates when brand-new model families launch.

## Developer-Supplied Post-Launch Reflections
- **Total Time Spent:** `[DEVELOPER TO COMPLETE]`
- **Production Deployment Notes:** `[DEVELOPER TO COMPLETE]`
