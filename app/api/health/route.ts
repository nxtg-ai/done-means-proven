import { geminiConfigured } from "@/lib/gemini";
import { GEMINI_MODEL } from "@/lib/limits";

export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json({
    ok: true,
    geminiConfigured: geminiConfigured(),
    model: GEMINI_MODEL,
  });
}
