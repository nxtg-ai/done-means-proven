# Done Means Proven

Paste an AI coding agent's "done" claim and its diff. Gemini splits the claim into checkable assertions and checks each one against real test and CI evidence.

A green suite is not proof. Tests can pass without exercising the change, or never run at all.

## Screenshots

The live app is a single receipt desk: load a fixture, paste a claim, and get a verdict per assertion.

![Home page with the three bundled fixtures](docs/screenshots/home.png)

![Hero demo loaded: fixture 2 inputs](docs/screenshots/hero-loaded.png)

## What it does

1. You paste the ticket, the agent's completion message, the diff, and the test or CI log. Or you load a bundled example.
2. Gemini, using structured JSON output, splits the claim into atomic assertions such as "orders of 10 or more get 10% off" and "the new tests ran".
3. Deterministic checks read the log and the diff: which tests ran, whether the suite passed, whether new test names appear in the log.
4. Gemini proposes a boundary test for each assertion, then judges each assertion against the evidence only: **Proven**, **Contradicted**, or **No evidence**.
5. A server-side guardrail refuses to leave an assertion marked proven when the quoted evidence does not support it. The page shows a receipt per assertion, an overall verdict of **done** or **not proven**, and a JSON export.

Unsupported assertions are never marked proven.

## Demo examples

The bundled inputs come from two public MIT repositories that existed before this hackathon:

| Example | Source | What the evidence shows |
| --- | --- | --- |
| Fixture 2: tests never ran | [nxtg-ai/forge-done-fixture-2](https://github.com/nxtg-ai/forge-done-fixture-2) tag `done` | Ticket DONE-2 is marked done. `python3 -m unittest -v` ran 7 tests and printed OK. The 4 new tests in `tests/pricing/test_bulk_tier.py` never appear in the log. |
| Fixture 1: boundary untested | [nxtg-ai/forge-done-fixture](https://github.com/nxtg-ai/forge-done-fixture) tag `done` | Ticket DONE-1 is marked done. The 6 tests pass. The new tests use quantities 12 and 3, never 10. |
| Fixture 1, fixed | same repo, tag `green` | The boundary tests for 9, 10, and 12 ran and passed. |

**Hero demo:** load fixture 2. The expected overall verdict is **not proven: the new tests never ran**.

This application was built during the Gemini API New Year Virtual Hackathon. The demo inputs are copied from those pre-existing fixtures.

## How to run locally

You need Node.js 22 or later and a Gemini API key from [Google AI Studio](https://aistudio.google.com/apikey).

```bash
git clone https://github.com/nxtg-ai/done-means-proven.git
cd done-means-proven
npm install
export GEMINI_API_KEY=your_key_here
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The key is read only on the server. Do not put it in client code.

```bash
npm test
npm run build
npm start
```

## Gemini API usage

- SDK: Google Gen AI SDK, `@google/genai`
- API: Interactions API, `ai.interactions.create`
- Model: `gemini-3.5-flash-lite`
- Output: structured JSON with a response schema
- Auth: `GEMINI_API_KEY` on the server
- Calls per verification: 1 live Gemini call after the deterministic log and diff checks
- Thinking level: `minimal`, with an 18 second per-call timeout so the receipt returns before the host proxy cuts the request

The verify route is rate limited: 8 requests per IP per 10 minutes, and 80 requests globally per 10 minutes. Combined input is capped at 80,000 characters.

If `GEMINI_API_KEY` is missing, `/api/verify` returns an error. The app does not invent a verdict.

## Project layout

```
app/                 Next.js UI and API routes
lib/                 Gemini client, evidence checks, guardrails, rate limit
data/examples.json   Bundled fixture inputs
submission/          Hackathon pitch, description, Gemini writeup, demo script
tests/               Deterministic evidence and guardrail tests
```

## Disclosures

- The demo diffs, tickets, and test logs are derived from the MIT-licensed fixtures named above. Those fixtures were published before this event.
- This repository and the web app were built during the hackathon.
- Fonts are IBM Plex Sans, IBM Plex Mono, and Fraunces, served through `next/font/google`.
- No other model APIs are used.

## License

Apache-2.0. See [LICENSE](LICENSE).

The fixture inputs remain under the MIT license of their source repositories.
