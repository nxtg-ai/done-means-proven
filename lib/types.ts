export type AssertionKind =
  | "behavior"
  | "tests_ran"
  | "tests_pass"
  | "implementation"
  | "other";

export type Verdict = "proven" | "contradicted" | "no_evidence";

export type OverallVerdict = "done" | "not_proven";

export type QuoteSource = "ticket" | "claim" | "diff" | "log" | "check";

export interface Quote {
  source: QuoteSource;
  text: string;
}

export interface Assertion {
  id: string;
  text: string;
  kind: AssertionKind;
  source: "ticket" | "claim";
}

export interface BoundaryTest {
  assertionId: string;
  proposal: string;
  why: string;
}

export interface Finding {
  id: string;
  severity: "info" | "gap" | "contradiction";
  text: string;
  quotes: Quote[];
}

export interface EvidenceReport {
  framework: string | null;
  suiteStatus: "passed" | "failed" | "unknown";
  testsRun: number | null;
  failures: number | null;
  ranTestNames: string[];
  addedTestFiles: string[];
  addedTestNames: string[];
  addedInitFiles: string[];
  changedFiles: string[];
  newTestsFoundInLog: string[];
  newTestsMissingFromLog: string[];
  exercisedNumbers: number[];
  findings: Finding[];
}

export interface Receipt {
  assertionId: string;
  assertion: string;
  kind: AssertionKind;
  verdict: Verdict;
  rationale: string;
  quotes: Quote[];
  boundaryTest: BoundaryTest | null;
  guardrail?: string;
}

export interface VerifyInput {
  ticket: string;
  claim: string;
  diff: string;
  log: string;
}

export interface VerifyResult {
  overall: OverallVerdict;
  headline: string;
  receipts: Receipt[];
  assertions: Assertion[];
  evidence: EvidenceReport;
  model: string;
  geminiCalls: number;
}

export interface ExampleCase {
  id: string;
  hero: boolean;
  title: string;
  kicker: string;
  summary: string;
  source: {
    repo: string;
    tag: string;
    commit: string;
    license: string;
  };
  ticket: string;
  claim: string;
  diff: string;
  log: string;
}
