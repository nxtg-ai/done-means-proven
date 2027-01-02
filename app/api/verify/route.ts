import { geminiConfigured } from "@/lib/gemini";
import { normalizeInput, verifyClaim } from "@/lib/pipeline";
import { checkRateLimit, clientIp } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";
export const maxDuration = 28;

export async function POST(request: Request) {
  const ip = clientIp(request);
  const limit = checkRateLimit(ip);
  if (!limit.ok) {
    return Response.json(
      { error: "Too many verification requests. Try again later." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSec) } },
    );
  }

  if (!geminiConfigured()) {
    return Response.json(
      {
        error:
          "GEMINI_API_KEY is not set on the server. This app calls the live Gemini API and does not invent a verdict.",
      },
      { status: 503 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Request body must be JSON." }, { status: 400 });
  }

  try {
    const input = normalizeInput((body ?? {}) as Record<string, string>);
    const result = await verifyClaim(input);
    return Response.json(result, {
      headers: { "X-RateLimit-Remaining": String(limit.remaining) },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Verification failed.";
    const status = /required|longer than|must be JSON/i.test(message) ? 400 : 502;
    return Response.json({ error: message }, { status });
  }
}
