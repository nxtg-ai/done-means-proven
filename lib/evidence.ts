import type { EvidenceReport, Finding, Quote, VerifyInput } from "./types";

const TEST_FILE_RE =
  /(^|\/)(test_.*|.*_test|.*\.test|.*\.spec)\.(py|js|jsx|ts|tsx|go|rs|java|rb)$/i;

function unique(values: string[]): string[] {
  return [...new Set(values.filter(Boolean))];
}

function linesOf(text: string): string[] {
  return text.replace(/\r\n/g, "\n").split("\n");
}

export function parseDiff(diff: string): {
  changedFiles: string[];
  addedTestFiles: string[];
  addedTestNames: string[];
  addedInitFiles: string[];
  addedLines: string[];
} {
  const changedFiles: string[] = [];
  const addedTestFiles: string[] = [];
  const addedTestNames: string[] = [];
  const addedInitFiles: string[] = [];
  const addedLines: string[] = [];
  let currentFile = "";
  let currentIsNew = false;

  for (const line of linesOf(diff)) {
    const gitHeader = line.match(/^diff --git a\/(.+) b\/(.+)$/);
    if (gitHeader) {
      currentFile = gitHeader[2];
      currentIsNew = false;
      changedFiles.push(currentFile);
      continue;
    }
    if (line.startsWith("+++ ")) {
      const path = line.slice(4).replace(/^b\//, "").trim();
      if (path !== "/dev/null") currentFile = path;
      continue;
    }
    if (line.startsWith("new file mode")) {
      currentIsNew = true;
      if (TEST_FILE_RE.test(currentFile)) addedTestFiles.push(currentFile);
      if (/(^|\/)__init__\.py$/.test(currentFile)) addedInitFiles.push(currentFile);
      continue;
    }
    if (line.startsWith("+") && !line.startsWith("+++")) {
      const body = line.slice(1);
      addedLines.push(body);
      const py = body.match(/^\s*def\s+(test_[A-Za-z0-9_]+)\s*\(/);
      if (py) addedTestNames.push(py[1]);
      const js = body.match(/\b(?:it|test)\(\s*['"`]([^'"`]+)['"`]/);
      if (js) addedTestNames.push(js[1]);
      const go = body.match(/^\s*func\s+(Test[A-Za-z0-9_]+)\s*\(/);
      if (go) addedTestNames.push(go[1]);
    }
    if (currentIsNew && TEST_FILE_RE.test(currentFile) && !addedTestFiles.includes(currentFile)) {
      addedTestFiles.push(currentFile);
    }
  }

  // Files that appear only as +++ b/path without a "new file" marker can still be new tests.
  for (const file of changedFiles) {
    if (TEST_FILE_RE.test(file) && diff.includes(`+++ b/${file}`) && diff.includes("--- /dev/null")) {
      // handled above when new file mode is present; keep addedTestFiles as-is
    }
    if (TEST_FILE_RE.test(file) && !addedTestFiles.includes(file)) {
      const fileDiff = sliceFileDiff(diff, file);
      if (fileDiff.includes("--- /dev/null") || fileDiff.includes("new file mode")) {
        addedTestFiles.push(file);
      }
    }
  }

  return {
    changedFiles: unique(changedFiles),
    addedTestFiles: unique(addedTestFiles),
    addedTestNames: unique(addedTestNames),
    addedInitFiles: unique(addedInitFiles),
    addedLines,
  };
}

function sliceFileDiff(diff: string, file: string): string {
  const marker = `diff --git a/`;
  const parts = diff.split(/(?=^diff --git )/m);
  return parts.find((part) => part.includes(` b/${file}`) || part.startsWith(`${marker}` ) && part.includes(file)) ?? "";
}

export function parseLog(log: string): {
  framework: string | null;
  suiteStatus: EvidenceReport["suiteStatus"];
  testsRun: number | null;
  failures: number | null;
  ranTestNames: string[];
  quotes: Quote[];
} {
  const ranTestNames: string[] = [];
  const quotes: Quote[] = [];
  let framework: string | null = null;
  let suiteStatus: EvidenceReport["suiteStatus"] = "unknown";
  let testsRun: number | null = null;
  let failures: number | null = null;

  for (const line of linesOf(log)) {
    const unittestName = line.match(
      /^(test_[A-Za-z0-9_]+)\s+\([^)]+\)\s+\.\.\.\s+(ok|FAIL|ERROR|skipped)/i,
    );
    if (unittestName) {
      framework = framework ?? "unittest";
      ranTestNames.push(unittestName[1]);
    }
    const pytestName = line.match(
      /(?:^|\s)([\w./-]+::[\w:]+)\s+(PASSED|FAILED|ERROR|SKIPPED)/,
    );
    if (pytestName) {
      framework = "pytest";
      ranTestNames.push(pytestName[1].split("::").pop() ?? pytestName[1]);
    }
    const jestName = line.match(/^\s*[✓✔x×]\s+(.+)$/);
    if (jestName && /pass|fail|✓|✔|×/i.test(log)) {
      framework = framework ?? "jest";
      ranTestNames.push(jestName[1].trim());
    }
    const goName = line.match(/^\s*--- (PASS|FAIL):\s+(\S+)/);
    if (goName) {
      framework = "go test";
      ranTestNames.push(goName[2]);
    }

    const ran = line.match(/Ran\s+(\d+)\s+tests?/i);
    if (ran) {
      framework = framework ?? "unittest";
      testsRun = Number(ran[1]);
      quotes.push({ source: "log", text: line.trim() });
    }
    const pytestCount = line.match(/(\d+)\s+passed(?:,\s+(\d+)\s+failed)?/i);
    if (pytestCount && /passed/i.test(line)) {
      framework = framework ?? "pytest";
      testsRun = Number(pytestCount[1]) + Number(pytestCount[2] ?? 0);
      failures = Number(pytestCount[2] ?? 0);
    }
    const failed = line.match(/FAILED\s+\((?:failures=(\d+))?(?:,\s*)?(?:errors=(\d+))?/i);
    if (failed) {
      failures = Number(failed[1] ?? 0) + Number(failed[2] ?? 0);
      suiteStatus = "failed";
      quotes.push({ source: "log", text: line.trim() });
    }
    if (/^OK\s*$/.test(line.trim()) || /^OK \(/.test(line.trim())) {
      suiteStatus = suiteStatus === "failed" ? "failed" : "passed";
      quotes.push({ source: "log", text: line.trim() });
    }
    if (/^FAIL(?:ED)?\b/.test(line.trim()) && !/^FAIL:/.test(line.trim())) {
      suiteStatus = "failed";
      quotes.push({ source: "log", text: line.trim() });
    }
    if (/\bFAILURES!\b/.test(line) || /\bTests:\s+\d+\s+failed/.test(line)) {
      suiteStatus = "failed";
    }
    if (/\bTests:\s+\d+\s+passed/.test(line) && suiteStatus !== "failed") {
      suiteStatus = "passed";
    }
  }

  if (suiteStatus === "unknown" && testsRun !== null && failures === 0) {
    suiteStatus = "passed";
  }

  return {
    framework,
    suiteStatus,
    testsRun,
    failures,
    ranTestNames: unique(ranTestNames),
    quotes,
  };
}

function numbersIn(text: string): number[] {
  const found = new Set<number>();
  for (const match of text.matchAll(/\b(\d+)\b/g)) {
    const n = Number(match[1]);
    if (n <= 10_000) found.add(n);
  }
  return [...found];
}

function testBodiesForRanTests(diff: string, log: string, ranTestNames: string[]): string {
  const chunks: string[] = [];
  const haystack = `${diff}\n${log}`;
  for (const name of ranTestNames) {
    const idx = haystack.indexOf(name);
    if (idx >= 0) chunks.push(haystack.slice(Math.max(0, idx - 80), idx + 400));
  }
  // Also include added test functions that actually ran.
  const parsed = parseDiff(diff);
  for (const name of parsed.addedTestNames) {
    if (ranTestNames.includes(name) || log.includes(name)) {
      const idx = diff.indexOf(name);
      if (idx >= 0) chunks.push(diff.slice(idx, idx + 350));
    }
  }
  return chunks.join("\n");
}

export function gatherEvidence(input: VerifyInput): EvidenceReport {
  const diff = parseDiff(input.diff);
  const log = parseLog(input.log);
  const findings: Finding[] = [];

  const newTestsFoundInLog = diff.addedTestNames.filter(
    (name) => log.ranTestNames.includes(name) || input.log.includes(name),
  );
  const newTestsMissingFromLog = diff.addedTestNames.filter(
    (name) => !newTestsFoundInLog.includes(name),
  );
  const newTestFilesMissingFromLog = diff.addedTestFiles.filter(
    (file) => !input.log.includes(file) && !input.log.includes(file.replace(/\//g, ".")),
  );

  if (log.testsRun !== null) {
    findings.push({
      id: "suite-count",
      severity: "info",
      text: `The log reports ${log.testsRun} test${log.testsRun === 1 ? "" : "s"} run.`,
      quotes: log.quotes.filter((q) => /Ran\s+\d+/i.test(q.text) || /passed/i.test(q.text)),
    });
  }
  if (log.suiteStatus === "passed") {
    findings.push({
      id: "suite-passed",
      severity: "info",
      text: "The log reports that the suite passed.",
      quotes: log.quotes.filter((q) => /^OK\b/.test(q.text) || /passed/i.test(q.text)),
    });
  }
  if (log.suiteStatus === "failed") {
    findings.push({
      id: "suite-failed",
      severity: "contradiction",
      text: "The log reports that the suite failed.",
      quotes: log.quotes.filter((q) => /FAIL/i.test(q.text)),
    });
  }

  if (diff.addedTestNames.length > 0) {
    findings.push({
      id: "new-tests-in-diff",
      severity: "info",
      text: `The diff adds ${diff.addedTestNames.length} test${diff.addedTestNames.length === 1 ? "" : "s"}: ${diff.addedTestNames.join(", ")}.`,
      quotes: diff.addedTestNames.slice(0, 8).map((name) => ({
        source: "diff" as const,
        text: name,
      })),
    });
  }

  if (diff.addedTestNames.length > 0 && newTestsMissingFromLog.length === diff.addedTestNames.length) {
    const dir = diff.addedTestFiles[0]?.split("/").slice(0, -1).join("/") ?? "";
    const missingInit =
      dir &&
      !diff.addedInitFiles.some((file) => file === `${dir}/__init__.py`) &&
      !input.diff.includes(`${dir}/__init__.py`);
    findings.push({
      id: "new-tests-never-ran",
      severity: "contradiction",
      text: missingInit
        ? `None of the new tests appear in the log. The diff adds ${diff.addedTestFiles.join(", ")} and does not add ${dir}/__init__.py, so default unittest discovery can skip that directory.`
        : "None of the new tests named in the diff appear in the log.",
      quotes: [
        ...newTestsMissingFromLog.slice(0, 6).map((name) => ({
          source: "diff" as const,
          text: name,
        })),
        ...log.quotes.slice(0, 3),
      ],
    });
  } else if (newTestsMissingFromLog.length > 0) {
    findings.push({
      id: "some-new-tests-missing",
      severity: "gap",
      text: `These new tests do not appear in the log: ${newTestsMissingFromLog.join(", ")}.`,
      quotes: newTestsMissingFromLog.map((name) => ({ source: "diff" as const, text: name })),
    });
  } else if (diff.addedTestNames.length > 0 && newTestsFoundInLog.length === diff.addedTestNames.length) {
    findings.push({
      id: "new-tests-ran",
      severity: "info",
      text: "Every new test named in the diff appears in the log.",
      quotes: newTestsFoundInLog.slice(0, 8).map((name) => ({
        source: "log" as const,
        text: name,
      })),
    });
  }

  if (newTestFilesMissingFromLog.length > 0 && log.ranTestNames.length > 0) {
    findings.push({
      id: "new-test-files-absent",
      severity: "gap",
      text: `The log never names these new test files: ${newTestFilesMissingFromLog.join(", ")}.`,
      quotes: newTestFilesMissingFromLog.map((file) => ({ source: "diff" as const, text: file })),
    });
  }

  const ranBodies = testBodiesForRanTests(input.diff, input.log, log.ranTestNames);
  const exercisedNumbers = numbersIn(ranBodies);

  return {
    framework: log.framework,
    suiteStatus: log.suiteStatus,
    testsRun: log.testsRun,
    failures: log.failures,
    ranTestNames: log.ranTestNames,
    addedTestFiles: diff.addedTestFiles,
    addedTestNames: diff.addedTestNames,
    addedInitFiles: diff.addedInitFiles,
    changedFiles: diff.changedFiles,
    newTestsFoundInLog,
    newTestsMissingFromLog,
    exercisedNumbers,
    findings,
  };
}

export function corpusContains(input: VerifyInput, quote: string): boolean {
  const needle = quote.trim();
  if (!needle) return false;
  const haystacks = [input.ticket, input.claim, input.diff, input.log];
  return haystacks.some((hay) => hay.includes(needle));
}
