# How Done Means Proven uses the Gemini API

Done Means Proven calls the Gemini API at runtime on the server. The browser never sees the key. The app reads `GEMINI_API_KEY` from the environment and uses the Google Gen AI SDK (`@google/genai`) with the Interactions API.

Deterministic code first parses the diff and the test log. Then each verification makes one live Gemini call to `gemini-3.5-flash-lite`, with structured JSON output (`response_format` MIME type `application/json` and a JSON schema) and `thinking_level` set to `minimal`. In that single response Gemini splits the claim into atomic assertions, proposes a boundary test for each, and judges each assertion Proven, Contradicted, or No evidence against the evidence only. Example assertions: "orders of 10 or more get 10% off" and "the new tests ran". A passing suite is not treated as proof of behavior. If the new tests never appear in the log, a claim that they ran cannot be proven. An 18 second timeout keeps the receipt inside the host request window.

A server-side guardrail then checks Gemini's verdicts. Quotes must appear in the submitted ticket, claim, diff, or log. If Gemini marks an assertion proven without supporting quotes, or if the new tests never ran, the verdict is downgraded. Unsupported assertions are never left as proven.

If the key is missing, the API returns an error. There is no mock path.

## Disclosures

- App framework: Next.js, React, TypeScript.
- SDK: `@google/genai` (Google Gen AI SDK).
- Fonts: IBM Plex Sans, IBM Plex Mono, and Fraunces, loaded through `next/font/google`.
- Demo inputs are copied from the pre-existing MIT repositories [nxtg-ai/forge-done-fixture](https://github.com/nxtg-ai/forge-done-fixture) and [nxtg-ai/forge-done-fixture-2](https://github.com/nxtg-ai/forge-done-fixture-2). Those fixtures existed before this hackathon. This application was built during the event.
- No other model APIs are called.
- Rate limiting is in-process on the verify route.
