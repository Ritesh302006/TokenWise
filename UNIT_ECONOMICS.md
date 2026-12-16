# Unit Economics

## Variable Cost Per Calculator Session
- **Deterministic Engine & Natural-Language Parsing:** $0.000 per session (runs locally in TypeScript without external LLM API fees).
- **Report Storage & Summary Export:** $0.000 marginal API cost using built-in `node:sqlite` persistence and client-side formatted `.txt` report generation.

## Revenue & Lead Value Model
- **Lead Generation Funnel:** Captures qualified engineering leads *after* value delivery (results dashboard).
- **High-Spend Qualification:** Accounts with >$1,000/month savings trigger the Meterline commercial introduction (`introduce_meterline`).
- **Low-Spend Retention:** Accounts with <$50/month savings convert to price-drop alert subscribers (`price_alert_subscriptions`), keeping them engaged for future model transitions.

## Developer-Supplied Commercial Assumptions
- **Target CAC:** `[DEVELOPER TO COMPLETE]`
- **Expected Lead-to-Meterline Conversion Rate:** `[DEVELOPER TO COMPLETE]`
- **Target Gross Margin:** `[DEVELOPER TO COMPLETE]`
