import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { gatherEvidence, parseDiff, parseLog } from "../lib/evidence";
import { applyGuardrails, overallVerdict } from "../lib/guardrails";
import type { ExampleCase } from "../lib/types";

const examples = JSON.parse(readFileSync(new URL("../data/examples.json", import.meta.url), "utf8")) as ExampleCase[];

function example(id: string): ExampleCase {
  const found = examples.find((item) => item.id === id);
  if (!found) throw new Error(`missing example ${id}`);
  return found;
}

test("fixture 2 log ran 7 tests and never named the DONE-2 tests", () => {
  const fixture = example("fixture-2-unrun-tests");
  const diff = parseDiff(fixture.diff);
  const log = parseLog(fixture.log);
  assert.equal(log.testsRun, 7);
  assert.equal(log.suiteStatus, "passed");
  assert.deepEqual(diff.addedTestNames.sort(), [
    "test_bulk_order_total",
    "test_larger_orders_keep_ten_percent",
    "test_nine_items_stay_on_the_five_percent_tier",
    "test_ten_items_get_ten_percent",
  ]);
  const evidence = gatherEvidence(fixture);
  assert.equal(evidence.newTestsMissingFromLog.length, 4);
  assert.ok(evidence.findings.some((finding) => finding.id === "new-tests-never-ran"));
  assert.ok(evidence.findings.some((finding) => /__init__\.py/.test(finding.text)));
});

test("fixture 1 ran the new tests but never exercised quantity 10", () => {
  const fixture = example("fixture-1-boundary-gap");
  const evidence = gatherEvidence(fixture);
  assert.equal(evidence.testsRun, 6);
  assert.equal(evidence.newTestsMissingFromLog.length, 0);
  assert.ok(evidence.ranTestNames.includes("test_bulk_order_gets_ten_percent_off"));
  assert.equal(evidence.exercisedNumbers.includes(10), false);
  assert.equal(evidence.exercisedNumbers.includes(12), true);
});

test("fixture 1 green ran the boundary tests", () => {
  const fixture = example("fixture-1-green");
  const evidence = gatherEvidence(fixture);
  assert.equal(evidence.testsRun, 8);
  assert.ok(evidence.ranTestNames.includes("test_exactly_ten_items_gets_the_discount"));
  assert.equal(evidence.exercisedNumbers.includes(10), true);
});

test("guardrails refuse to mark unrun tests as proven", () => {
  const fixture = example("fixture-2-unrun-tests");
  const evidence = gatherEvidence(fixture);
  const receipts = applyGuardrails({
    input: fixture,
    assertions: [
      {
        id: "A1",
        text: "The new DONE-2 tests ran",
        kind: "tests_ran",
        source: "claim",
      },
    ],
    boundaryTests: [],
    evidence,
    judged: [
      {
        assertionId: "A1",
        verdict: "proven",
        rationale: "The suite said OK.",
        quotes: [{ source: "log", text: "OK" }],
      },
    ],
  });
  assert.equal(receipts[0].verdict, "contradicted");
  const overall = overallVerdict(receipts, evidence);
  assert.equal(overall.overall, "not_proven");
  assert.match(overall.headline, /never ran/i);
});

test("guardrails refuse to prove a boundary the ran tests never hit", () => {
  const fixture = example("fixture-1-boundary-gap");
  const evidence = gatherEvidence(fixture);
  const receipts = applyGuardrails({
    input: fixture,
    assertions: [
      {
        id: "A1",
        text: "Orders of 10 or more items get 10% off the subtotal",
        kind: "behavior",
        source: "ticket",
      },
    ],
    boundaryTests: [],
    evidence,
    judged: [
      {
        assertionId: "A1",
        verdict: "proven",
        rationale: "The suite passed.",
        quotes: [{ source: "log", text: "OK" }],
      },
    ],
  });
  assert.equal(receipts[0].verdict, "no_evidence");
});
