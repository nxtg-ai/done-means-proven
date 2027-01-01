import { gatherEvidence } from "./evidence";
import { extractAssertions, judgeAssertions } from "./gemini";
import { applyGuardrails, overallVerdict } from "./guardrails";
import { GEMINI_MODEL, MAX_FIELD_CHARS, MAX_TOTAL_CHARS } from "./limits";
import type { VerifyInput, VerifyResult } from "./types";

export function normalizeInput(raw: Partial<VerifyInput>): VerifyInput {
  const ticket = String(raw.ticket ?? "").trim();
  const claim = String(raw.claim ?? "").trim();
  const diff = String(raw.diff ?? "").trim();
  const log = String(raw.log ?? "").trim();
  if (!ticket || !claim || !diff || !log) {
    throw new Error("Ticket, completion message, diff, and test/CI log are all required.");
  }
  for (const [name, value] of Object.entries({ ticket, claim, diff, log })) {
    if (value.length > MAX_FIELD_CHARS) {
      throw new Error(`${name} is longer than ${MAX_FIELD_CHARS} characters.`);
    }
  }
  if (ticket.length + claim.length + diff.length + log.length > MAX_TOTAL_CHARS) {
    throw new Error(`Combined input is longer than ${MAX_TOTAL_CHARS} characters.`);
  }
  return { ticket, claim, diff, log };
}

export async function verifyClaim(input: VerifyInput): Promise<VerifyResult> {
  const extracted = await extractAssertions(input);
  const evidence = gatherEvidence(input);
  const judged = await judgeAssertions({
    input,
    assertions: extracted.assertions,
    boundaryTests: extracted.boundaryTests,
    evidence,
  });
  const receipts = applyGuardrails({
    input,
    assertions: extracted.assertions,
    boundaryTests: extracted.boundaryTests,
    evidence,
    judged: judged.receipts ?? [],
  });
  const overall = overallVerdict(receipts);
  return {
    overall: overall.overall,
    headline: overall.headline,
    receipts,
    assertions: extracted.assertions,
    evidence,
    model: GEMINI_MODEL,
    geminiCalls: 2,
  };
}
