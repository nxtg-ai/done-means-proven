# Done Means Proven

## Problem

Coding agents often finish a ticket by saying the work is done. A test run can still print OK while never exercising the change, or while never running the new tests at all. Reviewers then treat a green log as proof.

Two public MIT fixtures from NXTG.AI show the failure:

- [forge-done-fixture](https://github.com/nxtg-ai/forge-done-fixture): ticket DONE-1 says orders of 10 or more items get 10% off. The change is marked done and 6 tests pass. No test uses an order of exactly 10.
- [forge-done-fixture-2](https://github.com/nxtg-ai/forge-done-fixture-2): ticket DONE-2 is marked done and `python3 -m unittest` says OK with 7 tests. The 4 new tests in `tests/pricing/` never run, because that directory has no `__init__.py`.

## Who it helps

Engineers, reviewers, and teams that accept work from coding agents. The tool is for the moment after the agent says "done" and before a human trusts the claim.

## How it works

1. Paste the ticket, the agent's completion message, the diff, and the test or CI log. Or load a bundled fixture.
2. Gemini returns structured JSON that splits the claim into atomic assertions, such as "orders of 10 or more get 10% off" and "the new tests ran".
3. Deterministic checks read the log and the diff: which tests ran, whether the suite passed, whether new test names appear in the log.
4. Gemini proposes a boundary test for each assertion, then judges each assertion against the evidence only: Proven, Contradicted, or No evidence.
5. A server-side guardrail refuses to mark an assertion proven when the quoted evidence does not support it. The page shows a receipt per assertion, an overall verdict of done or not proven, and a JSON export.

The hero demo loads fixture 2 and returns **not proven: the new tests never ran**.
