import { listExamples } from "@/lib/examples";

export async function GET() {
  return Response.json({ examples: listExamples() });
}
