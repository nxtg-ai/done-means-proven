import { Verifier } from "./verifier";
import { listExamples } from "@/lib/examples";
import { geminiConfigured } from "@/lib/gemini";

export const dynamic = "force-dynamic";

export default function HomePage() {
  return <Verifier examples={listExamples()} geminiReady={geminiConfigured()} />;
}
