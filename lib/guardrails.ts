import { corpusContains } from "./evidence";
import type {
  Assertion,
  BoundaryTest,
  EvidenceReport,
  OverallVerdict,
  Quote,
  Receipt,
  VerifyInput,
} from "./types";

function claimedNumbers(text: string): number[] {
  const values = new Set<number>();
  for (const match of text.matchAll(/\b(\d+)\b/g)) {
    const n = Number(match[1]);
    if (n > 0 && n <= 10_000) values.add(n);
  }
  return [...values];
}

function looksLikeTestsRanClaim(assertion: Assertion): boolean {
  if (assertion.kind === "tests_ran") return true;
  return /\b(tests? (ran|passed|were run)|unittest|pytest|ci)\b/i.test(assertion.text) &&
    /\b(ran|run|pass|passing|passed)\b/i.test(assertion.text);
}

function looksLikeBehaviorClaim(assertion: Assertion): boolean {
  return assertion.kind === "behavior" || /\b(\d+\s*%|percent|off|discount|or more)\b/i.test(assertion.text);
}

function sanitizeQuotes(input: VerifyInput, quotes: Quote[], evidence: EvidenceReport): Quote[] {
  const allowedChecks = evidence.findings.flatMap((finding) => [
    finding.text,
    ...finding.quotes.map((quote) => quote.text),
  ]);
  return quotes
    .filter((quote) => quote?.text?.trim())
    .map((quote) => ({
      source: quote.source,
      text: quote.text.trim().slice(0, 500),
    }))
    .filter((quote) => {
      if (quote.source === "check") {
        return allowedChecks.some((text) => text.includes(quote.text) || quote.text.includes(text));
      }
      return corpusContains(input, quote.text);
    })
    .slice(0, 6);
}

export function applyGuardrails(args: {
  input: VerifyInput;
  assertions: Assertion[];
  boundaryTests: BoundaryTest[];
  evidence: EvidenceReport;
  judged: { assertionId: string; verdict: Receipt["verdict"]; rationale: string; quotes: Quote[] }[];
}): Receipt[] {
  const byId = new Map(args.judged.map((item) => [item.assertionId, item]));

  return args.assertions.map((assertion) => {
    const judged = byId.get(assertion.id);
    const boundaryTest =
      args.boundaryTests.find((item) => item.assertionId === assertion.id) ?? null;
    let verdict = judged?.verdict ?? "no_evidence";
    let rationale = judged?.rationale?.trim() || "No judgment was returned for this assertion.";
    let quotes = sanitizeQuotes(args.input, judged?.quotes ?? [], args.evidence);
    let guardrail: string | undefined;

    const newTestsNeverRan =
      args.evidence.addedTestNames.length > 0 &&
      args.evidence.newTestsMissingFromLog.length === args.evidence.addedTestNames.length;

    if (newTestsNeverRan && looksLikeTestsRanClaim(assertion) && verdict === "proven") {
      verdict = "contradicted";
      guardrail = "New tests named in the diff never appear in the log, so a tests-ran claim cannot be proven.";
      rationale = `${rationale} ${guardrail}`;
      quotes = [
        ...args.evidence.findings
          .filter((finding) => finding.id === "new-tests-never-ran")
          .flatMap((finding) => finding.quotes)
          .slice(0, 4),
        ...quotes,
      ].slice(0, 6);
    }

    if (newTestsNeverRan && looksLikeTestsRanClaim(assertion) && verdict === "no_evidence") {
      verdict = "contradicted";
      guardrail = "The log does not show the new tests running.";
    }

    if (looksLikeBehaviorClaim(assertion) && verdict === "proven") {
      const numbers = claimedNumbers(assertion.text);
      const missing = numbers.filter(
        (n) => n >= 2 && !args.evidence.exercisedNumbers.includes(n),
      );
      // If the claim names a boundary such as 10 and no ran test mentions 10, it is not proven.
      if (missing.length > 0 && numbers.some((n) => n >= 5)) {
        verdict = "no_evidence";
        guardrail = `No test that ran exercises ${missing.join(", ")}. A passing suite that never hits the claimed boundary is not proof.`;
        rationale = `${rationale} ${guardrail}`;
      }
    }

    if (verdict === "proven") {
      const supporting = quotes.filter((quote) => quote.source === "log" || quote.source === "diff" || quote.source === "check");
      if (supporting.length === 0) {
        verdict = "no_evidence";
        guardrail = "A proven verdict needs a quote from the log, the diff, or a deterministic check.";
        rationale = `${rationale} ${guardrail}`;
      }
    }

    if (args.evidence.suiteStatus === "failed" && assertion.kind === "tests_pass" && verdict === "proven") {
      verdict = "contradicted";
      guardrail = "The log shows the suite failed.";
    }

    return {
      assertionId: assertion.id,
      assertion: assertion.text,
      kind: assertion.kind,
      verdict,
      rationale: rationale.slice(0, 800),
      quotes,
      boundaryTest,
      guardrail,
    };
  });
}

export function overallVerdict(
  receipts: Receipt[],
  evidence?: { addedTestNames: string[]; newTestsMissingFromLog: string[] },
): {
  overall: OverallVerdict;
  headline: string;
} {
  const contradicted = receipts.filter((item) => item.verdict === "contradicted");
  const missing = receipts.filter((item) => item.verdict === "no_evidence");
  if (receipts.length > 0 && contradicted.length === 0 && missing.length === 0) {
    return {
      overall: "done",
      headline: "Done. Every assertion is backed by quoted test or CI evidence.",
    };
  }
  const testsNeverRan =
    Boolean(evidence?.addedTestNames.length) &&
    evidence?.newTestsMissingFromLog.length === evidence?.addedTestNames.length;
  if (
    testsNeverRan ||
    contradicted.some((item) => /never (ran|appear)|does not appear in the log/i.test(item.rationale + item.assertion))
  ) {
    return {
      overall: "not_proven",
      headline: "Not proven: the new tests never ran.",
    };
  }
  if (contradicted.length > 0) {
    return {
      overall: "not_proven",
      headline: `Not proven: ${contradicted.length} assertion${contradicted.length === 1 ? " is" : "s are"} contradicted by the evidence.`,
    };
  }
  return {
    overall: "not_proven",
    headline: `Not proven: ${missing.length} assertion${missing.length === 1 ? " has" : "s have"} no supporting evidence.`,
  };
}
