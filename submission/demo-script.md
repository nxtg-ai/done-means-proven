# Demo script (about 90 seconds)

Judges watch the first two minutes. This script stays inside that window. The fixture-2 result should land in under 30 seconds.

## Shot list

| Time | Shot | On screen | Voiceover |
| --- | --- | --- | --- |
| 0:00–0:08 | Title | Home page: **Done Means Proven** | Coding agents say the work is done. A green test log is not proof. |
| 0:08–0:16 | Problem | Hero card: Fixture 2, tests never ran | This fixture is marked done. The suite says OK. Watch what the receipt does with that. |
| 0:16–0:22 | Load | Click **Load hero demo**. Ticket, claim, diff, and log fill in. | Ticket DONE-2: orders of 10 or more get 10% off. The agent says the tests pass. |
| 0:22–0:28 | Evidence | Scroll the log: 7 named tests, none from `tests/pricing/` | The log ran 7 tests. The four new DONE-2 tests are not among them. |
| 0:28–0:45 | Verify | Click **Prove or reject**. Receipt appears. Stamp: **NOT PROVEN**. Headline: the new tests never ran. | Gemini split the claim. The checker found the new tests never ran. The receipt refuses to call that done. |
| 0:45–0:58 | Receipts | Assertion cards: Contradicted / No evidence, quoted log lines, boundary tests | Each assertion gets a receipt. Unsupported claims stay unproven. |
| 0:58–1:10 | Contrast | Load Fixture 1. Verify. Tests ran, but quantity 10 was never exercised. | Fixture 1 is different: the new tests did run, and still never checked an order of exactly 10. |
| 1:10–1:22 | Export | Click **Export JSON** | The same receipt exports as JSON. |
| 1:22–1:30 | Close | Title card | Done means proven. If the evidence is missing, the claim stays open. |

## Spoken script

Coding agents say the work is done. A green test log is not proof.

This public fixture is marked done. The suite says OK. Watch the receipt.

Ticket DONE-2 asks for 10 percent off orders of 10 or more. The agent says the new tests pass. The log ran 7 tests. The four DONE-2 tests are not among them.

Prove or reject. Gemini splits the claim into assertions. Deterministic checks read the log. The stamp says not proven: the new tests never ran.

Each assertion gets a quoted receipt. A claim without evidence stays open.

Fixture 1 is the other failure: the tests ran, and still never checked an order of exactly 10.

Done means proven.
