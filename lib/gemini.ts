import { GoogleGenAI } from "@google/genai";
import { GEMINI_MODEL } from "./limits";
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
  const interaction = await ai.interactions.create({
    model: GEMINI_MODEL,
    input: prompt,
    store: false,
    generation_config: {
      thinking_level: "low",
    },
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema,
    },
  });
  const text = interaction.output_text?.trim();
  if (!text) {
    throw new Error("Gemini returned an empty response.");
  }
  return JSON.parse(text) as T;
}

const assertionSchema = {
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
  },
  required: ["assertions", "boundaryTests"],
};

const judgeSchema = {
  type: "object",
  properties: {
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
  required: ["headline", "receipts"],
};

export async function extractAssertions(input: VerifyInput): Promise<{
  assertions: Assertion[];
  boundaryTests: BoundaryTest[];
}> {
  const prompt = `You split an AI coding agent's "done" claim into atomic, checkable assertions.

Rules:
- Each assertion must be a single fact that test or CI evidence could prove or contradict.
- Include ticket acceptance criteria and claims from the completion message.
- Include process claims such as "the new tests ran" or "the suite passed" when the agent says them.
- Propose one boundary test per assertion: the smallest check that would actually exercise the claim.
- Do not judge yet. Do not invent files or tests that are not implied by the ticket or claim.
- Use ids A1, A2, A3, ...
- Keep 3 to 8 assertions.

TICKET / ACCEPTANCE CRITERIA:
${input.ticket}

AGENT COMPLETION MESSAGE:
${input.claim}

DIFF (for context only; do not treat the diff as proof):
${input.diff.slice(0, 12000)}
`;

  const parsed = await structuredJson<{
    assertions: Assertion[];
    boundaryTests: BoundaryTest[];
  }>(prompt, assertionSchema);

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
  };
}

export async function judgeAssertions(args: {
  input: VerifyInput;
  assertions: Assertion[];
  boundaryTests: BoundaryTest[];
  evidence: EvidenceReport;
}): Promise<{ headline: string; receipts: Omit<Receipt, "assertion" | "kind" | "boundaryTest">[] }> {
  const prompt = `You judge each assertion against evidence only.

Verdicts:
- proven: quoted test or CI evidence supports the assertion.
- contradicted: quoted evidence shows the assertion is false.
- no_evidence: the evidence does not support the assertion.

Hard rules:
- A passing suite is not proof that a behavior is true.
- If the new tests never appear in the log, any claim that those tests ran is contradicted.
- If a numeric boundary in the assertion was never exercised by a test that ran, the behavior is not proven.
- The agent's completion message is a claim, not evidence.
- The diff shows what changed. It is not a passing test.
- Quote only text that appears in the ticket, claim, diff, log, or the deterministic findings.
- If you cannot quote supporting evidence, you must not mark the assertion proven.
- Unsupported assertions are never proven.

ASSERTIONS:
${JSON.stringify(args.assertions, null, 2)}

BOUNDARY TESTS:
${JSON.stringify(args.boundaryTests, null, 2)}

DETERMINISTIC FINDINGS:
${JSON.stringify(args.evidence, null, 2)}

TICKET:
${args.input.ticket}

CLAIM:
${args.input.claim}

DIFF:
${args.input.diff.slice(0, 12000)}

LOG:
${args.input.log.slice(0, 12000)}
`;

  return structuredJson(prompt, judgeSchema);
}
