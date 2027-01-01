"use client";

import { useMemo, useState } from "react";
import type { ExampleCase, Receipt, VerifyResult } from "@/lib/types";

type Fields = {
  ticket: string;
  claim: string;
  diff: string;
  log: string;
};

const empty: Fields = { ticket: "", claim: "", diff: "", log: "" };

function verdictLabel(verdict: Receipt["verdict"]): string {
  if (verdict === "proven") return "Proven";
  if (verdict === "contradicted") return "Contradicted";
  return "No evidence";
}

export function Verifier({
  examples,
  geminiReady,
}: {
  examples: ExampleCase[];
  geminiReady: boolean;
}) {
  const hero = examples.find((example) => example.hero) ?? examples[0];
  const [fields, setFields] = useState<Fields>(empty);
  const [activeExample, setActiveExample] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<VerifyResult | null>(null);

  const filled = useMemo(
    () => Boolean(fields.ticket && fields.claim && fields.diff && fields.log),
    [fields],
  );

  function loadExample(example: ExampleCase) {
    setFields({
      ticket: example.ticket,
      claim: example.claim,
      diff: example.diff,
      log: example.log,
    });
    setActiveExample(example.id);
    setResult(null);
    setError(null);
    requestAnimationFrame(() => {
      document.getElementById("receipt-desk")?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  async function onVerify() {
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const response = await fetch("/api/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(fields),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Verification failed.");
      }
      setResult(data as VerifyResult);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Verification failed.");
    } finally {
      setBusy(false);
    }
  }

  function downloadJson() {
    if (!result) return;
    const blob = new Blob([JSON.stringify(result, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "done-means-proven-receipt.json";
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <main className="shell">
      <header className="hero">
        <p className="eyebrow">NXTG.AI · Gemini API New Year Hackathon</p>
        <h1>Done Means Proven</h1>
        <p className="lede">
          Paste an AI coding agent&apos;s &quot;done&quot; claim and its diff. Gemini splits the
          claim into checkable assertions and checks each one against real test and CI evidence.
        </p>
        <ol className="steps">
          <li>Split the claim</li>
          <li>Collect log and diff evidence</li>
          <li>Judge each assertion</li>
          <li>Issue a receipt</li>
        </ol>
      </header>

      {!geminiReady && (
        <p className="banner" role="status">
          This server has no Gemini API key yet. Examples still load. Verification calls the live
          Gemini API and will not invent a verdict.
        </p>
      )}

      <section className="examples" aria-label="Bundled examples">
        {examples.map((example) => (
          <button
            key={example.id}
            type="button"
            className={`example ${example.hero ? "hero-example" : ""} ${activeExample === example.id ? "active" : ""}`}
            onClick={() => loadExample(example)}
          >
            <span className="kicker">{example.kicker}</span>
            <strong>{example.title}</strong>
            <span>{example.summary}</span>
          </button>
        ))}
      </section>

      <section className="workspace">
        <div className="fields">
          <label>
            Ticket / acceptance criteria
            <textarea
              value={fields.ticket}
              onChange={(event) => setFields({ ...fields, ticket: event.target.value })}
              rows={5}
              spellCheck={false}
            />
          </label>
          <label>
            Agent completion message
            <textarea
              value={fields.claim}
              onChange={(event) => setFields({ ...fields, claim: event.target.value })}
              rows={5}
              spellCheck={false}
            />
          </label>
          <label>
            Diff
            <textarea
              className="mono"
              value={fields.diff}
              onChange={(event) => setFields({ ...fields, diff: event.target.value })}
              rows={12}
              spellCheck={false}
            />
          </label>
          <label>
            Test / CI log
            <textarea
              className="mono"
              value={fields.log}
              onChange={(event) => setFields({ ...fields, log: event.target.value })}
              rows={12}
              spellCheck={false}
            />
          </label>
        </div>

        <aside className="panel" id="receipt-desk">
          <p className="panel-kicker">Receipt desk</p>
          <h2>Check the claim</h2>
          <p>
            Unsupported assertions are never marked proven. A green suite is evidence that tests
            passed, not that the change was exercised.
          </p>
          <div className="actions">
            <button type="button" className="primary" disabled={!filled || busy} onClick={onVerify}>
              {busy ? "Checking evidence…" : "Prove or reject"}
            </button>
            {hero && (
              <button type="button" className="ghost" onClick={() => loadExample(hero)}>
                Load hero demo
              </button>
            )}
          </div>
          {busy && (
            <ol className="progress">
              <li>Gemini splits the claim into assertions</li>
              <li>Deterministic checks read the log and diff</li>
              <li>Gemini judges each assertion against that evidence</li>
            </ol>
          )}
          {error && <p className="error">{error}</p>}
        </aside>
      </section>

      {result && (
        <section className="receipt" aria-live="polite">
          <div className={`stamp ${result.overall}`}>
            {result.overall === "done" ? "DONE" : "NOT PROVEN"}
          </div>
          <div className="receipt-head">
            <p className="panel-kicker">Verification receipt</p>
            <h2>{result.headline}</h2>
            <p>
              Model {result.model} · {result.geminiCalls} live Gemini calls ·{" "}
              {result.receipts.length} assertions
            </p>
            <button type="button" className="ghost" onClick={downloadJson}>
              Export JSON
            </button>
          </div>

          <div className="findings">
            <h3>Deterministic checks</h3>
            <ul>
              {result.evidence.findings.map((finding) => (
                <li key={finding.id} className={finding.severity}>
                  {finding.text}
                </li>
              ))}
            </ul>
          </div>

          <div className="cards">
            {result.receipts.map((receipt) => (
              <article key={receipt.assertionId} className={`card ${receipt.verdict}`}>
                <header>
                  <span className="id">{receipt.assertionId}</span>
                  <span className="badge">{verdictLabel(receipt.verdict)}</span>
                </header>
                <h3>{receipt.assertion}</h3>
                <p>{receipt.rationale}</p>
                {receipt.quotes.length > 0 && (
                  <blockquote>
                    {receipt.quotes.map((quote, index) => (
                      <p key={`${receipt.assertionId}-${index}`}>
                        <span>{quote.source}</span>
                        {quote.text}
                      </p>
                    ))}
                  </blockquote>
                )}
                {receipt.boundaryTest && (
                  <p className="boundary">
                    <strong>Boundary test.</strong> {receipt.boundaryTest.proposal}{" "}
                    <em>{receipt.boundaryTest.why}</em>
                  </p>
                )}
              </article>
            ))}
          </div>
        </section>
      )}

      <footer>
        <p>
          Demo inputs come from the public MIT fixtures{" "}
          <a href="https://github.com/nxtg-ai/forge-done-fixture">forge-done-fixture</a> and{" "}
          <a href="https://github.com/nxtg-ai/forge-done-fixture-2">forge-done-fixture-2</a>. This
          app was built during the hackathon. The Gemini API key stays on the server.
        </p>
      </footer>
    </main>
  );
}
