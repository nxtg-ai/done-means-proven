import { GoogleGenAI } from "@google/genai";
import { GEMINI_CALL_TIMEOUT_MS, GEMINI_MODEL } from "./limits";
import type { Assertion, BoundaryTest, EvidenceReport, Receipt, VerifyInput } from "./types";

export function geminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

function client(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not set on the server.");
  }
  return new GoogleGenAI({ apiKey });
}

async function structuredJson<T>(prompt: string, schema: Record<string, unknown>): Promise<T> {
  const ai = client();
  const interaction = await Promise.race([
    ai.interactions.create(
      {
        model: GEMINI_MODEL,
        input: prompt,
        store: false,
        generation_config: {
          thinking_level: "minimal",
        },
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema,
        },
      },
      { timeout_ms: GEMINI_CALL_TIMEOUT_MS },
    ),
    new Promise<never>((_, reject) => {
      setTimeout(() => reject(new Error("Gemini timed out before the host request window.")), GEMINI_CALL_TIMEOUT_MS);
    }),
  ]);
  const text = interaction.output_text?.trim();
  if (!text) {
    throw new Error("Gemini returned an empty response.");
  }
  return JSON.parse(text) as T;
}

const verifySchema = {
  type: "object",
  properties: {
    assertions: {
      type: "array",
      items: {
        type: "object",
        properties: {
          id: { type: "string" },
          text: { type: "string" },
          kind: {
            type: "string",
            enum: ["behavior", "tests_ran", "tests_pass", "implementation", "other"],
          },
          source: { type: "string", enum: ["ticket", "claim"] },
        },
        required: ["id", "text", "kind", "source"],
      },
    },
    boundaryTests: {
      type: "array",
      items: {
        type: "object",
        properties: {
          assertionId: { type: "string" },
          proposal: { type: "string" },
          why: { type: "string" },
        },
        required: ["assertionId", "proposal", "why"],
      },
    },
    headline: { type: "string" },
    receipts: {
      type: "array",
      items: {
        type: "object",
        properties: {
          assertionId: { type: "string" },
          verdict: { type: "string", enum: ["proven", "contradicted", "no_evidence"] },
          rationale: { type: "string" },
          quotes: {
            type: "array",
            items: {
              type: "object",
              properties: {
                source: { type: "string", enum: ["ticket", "claim", "diff", "log", "check"] },
                text: { type: "string" },
              },
              required: ["source", "text"],
            },
          },
        },
        required: ["assertionId", "verdict", "rationale", "quotes"],
      },
    },
  },
  required: ["assertions", "boundaryTests", "headline", "receipts"],
};

function compactEvidence(evidence: EvidenceReport) {
  return {
    framework: evidence.framework,
    suiteStatus: evidence.suiteStatus,
    testsRun: evidence.testsRun,
    ranTestNames: evidence.ranTestNames,
    addedTestFiles: evidence.addedTestFiles,
    addedTestNames: evidence.addedTestNames,
    newTestsFoundInLog: evidence.newTestsFoundInLog,
    newTestsMissingFromLog: evidence.newTestsMissingFromLog,
    exercisedNumbers: evidence.exercisedNumbers,
    findings: evidence.findings.map((finding) => ({
      id: finding.id,
      severity: finding.severity,
      text: finding.text,
      quotes: finding.quotes,
    })),
  };
}

export async function analyzeClaim(args: {
  input: VerifyInput;
  evidence: EvidenceReport;
}): Promise<{
  assertions: Assertion[];
  boundaryTests: BoundaryTest[];
  headline: string;
  receipts: Omit<Receipt, "assertion" | "kind" | "boundaryTest">[];
}> {
  const prompt = `You verify an AI coding agent's "done" claim against evidence.

Do all of this in one JSON response:
1. Split the ticket and completion message into 3 to 8 atomic assertions. Use ids A1, A2, A3.
2. Propose one boundary test per assertion.
3. Judge each assertion against the evidence only: proven, contradicted, or no_evidence.
4. Quote evidence for every receipt.

Hard rules:
- A passing suite is not proof that a behavior is true.
- If the new tests never appear in the log, any claim that those tests ran is contradicted.
- If a numeric boundary in the assertion was never exercised by a test that ran, the behavior is not proven.
- The agent's completion message is a claim, not evidence.
- The diff shows what changed. It is not a passing test.
- Quote only text that appears in the ticket, claim, diff, log, or the deterministic findings.
- If you cannot quote supporting evidence, you must not mark the assertion proven.
- Unsupported assertions are never proven.

TICKET:
${args.input.ticket}

CLAIM:
${args.input.claim}

DIFF:
${args.input.diff.slice(0, 8000)}

LOG:
${args.input.log.slice(0, 8000)}

DETERMINISTIC FINDINGS:
${JSON.stringify(compactEvidence(args.evidence))}
`;

  const parsed = await structuredJson<{
    assertions: Assertion[];
    boundaryTests: BoundaryTest[];
    headline: string;
    receipts: Omit<Receipt, "assertion" | "kind" | "boundaryTest">[];
  }>(prompt, verifySchema);

  const assertions = (parsed.assertions ?? [])
    .filter((item) => item?.id && item?.text)
    .slice(0, 8)
    .map((item, index) => ({
      id: item.id || `A${index + 1}`,
      text: String(item.text).slice(0, 400),
      kind: item.kind ?? "other",
      source: (item.source === "ticket" ? "ticket" : "claim") as Assertion["source"],
    }));

  if (assertions.length === 0) {
    throw new Error("Gemini did not return any assertions.");
  }

  return {
    assertions,
    boundaryTests: (parsed.boundaryTests ?? []).slice(0, 8),
    headline: parsed.headline ?? "",
    receipts: parsed.receipts ?? [],
  };
}
