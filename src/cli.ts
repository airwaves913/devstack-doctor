#!/usr/bin/env node
import { readSync } from "node:fs";
import { MAX_SNAPSHOT_BYTES } from "./core/snapshot.js";
import { scan, checks } from "./core.js";
import { markdown, sarif } from "./reporters.js";
import { fix } from "./fix.js";
import { init } from "./init.js";
import { severityLabel, shouldColor } from "./utils/color.js";
const count = (value: number, noun: string) =>
  `${value} ${noun}${value === 1 ? "" : "s"}`;
function main(): void {
  const args = process.argv.slice(2);
  const command = args[0]?.startsWith("-") ? "scan" : (args.shift() ?? "scan");
  const usage =
    "devstack-doctor [scan] --snapshot [--json | --format json|markdown|sarif] [--strict] [--verbose] [--framework nextjs]\ndevstack-doctor fix [--dry-run]\ndevstack-doctor init\ndevstack-doctor list-checks [--verbose]\ndevstack-doctor --version";
  if ((args.length === 1 && args[0] === "--help") || command === "help") {
    console.log(usage);
    return;
  }
  if (command === "scan" && args.length === 1 && args[0] === "--version") {
    console.log("0.1.0");
    return;
  }
  if (
    command === "list-checks" &&
    (args.length === 0 || (args.length === 1 && args[0] === "--verbose"))
  ) {
    for (const c of checks) {
      console.log(`${c.id} [${c.severity}] ${c.description}`);
      if (args.includes("--verbose"))
        console.log(`  Why: ${c.rationale}\n  Remedy: ${c.remedy}`);
    }
    return;
  }
  if (
    command === "fix" &&
    (args.length === 0 || (args.length === 1 && args[0] === "--dry-run"))
  ) {
    const result = fix(args.includes("--dry-run"));
    console.log(result.message);
    if (result.status === "error") process.exitCode = 2;
    return;
  }
  if (command === "init" && args.length === 0) {
    const result = init();
    console.log(result.message);
    if (!result.ok) process.exitCode = 2;
    return;
  }
  let format = "text",
    strict = false,
    verbose = false,
    snapshot = false,
    framework: string | undefined,
    formatSelected = false,
    invalid = command !== "scan";
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--snapshot" && !snapshot) snapshot = true;
    else if (arg === "--strict" && !strict) strict = true;
    else if (arg === "--verbose" && !verbose) verbose = true;
    else if (arg === "--framework" && !framework && i + 1 < args.length) {
      framework = args[++i];
      if (framework !== "nextjs") invalid = true;
    } else if (arg === "--json" && !formatSelected) {
      format = "json";
      formatSelected = true;
    } else if (arg === "--format" && !formatSelected && i + 1 < args.length) {
      format = args[++i];
      formatSelected = true;
      if (!["json", "markdown", "sarif"].includes(format)) invalid = true;
    } else invalid = true;
  }
  if (invalid) {
    console.error(`Unsupported command or option.\n${usage}`);
    process.exitCode = 2;
    return;
  }
  if (!snapshot) {
    console.error(
      "Live project scans are disabled. Use scan --snapshot and supply JSON on standard input.",
    );
    process.exitCode = 2;
    return;
  }
  let result: ReturnType<typeof scan>;
  try {
    result = scan(
      readSnapshot(),
      framework
        ? {
            framework: "nextjs",
            checks: checks.filter((c) => c.id !== "WEB-001"),
          }
        : {},
    );
  } catch {
    console.error("Unable to scan: check snapshot input and configuration.");
    process.exitCode = 2;
    return;
  }
  if (format === "json") console.log(JSON.stringify(result, null, 2));
  else if (format === "markdown") process.stdout.write(markdown(result));
  else if (format === "sarif")
    console.log(JSON.stringify(sarif(result), null, 2));
  else {
    console.log(
      `DevStack Doctor — health ${result.score}/100\n${count(result.checks, "check")}: ${result.executed} executed, ${result.passed} passed, ${count(result.findings.length, "finding")}, ${result.skipped} skipped, ${result.failed.length} failed\nFindings: ${count(result.counts.errors, "error")}, ${count(result.counts.warnings, "warning")}, ${count(result.counts.recommendations, "recommendation")}\nTechnologies: ${result.technologies.join(", ") || "none detected"}`,
    );
    if (result.framework)
      console.log(`Framework selection: ${result.framework}`);
    if (result.excludedIds.length)
      console.log(`Excluded: ${result.excludedIds.join(", ")}`);
    if (verbose) {
      console.log(`Passed: ${result.passedIds.join(", ") || "none"}`);
      console.log(
        `Skipped: ${result.skippedDetails.map(({ id, reason }) => `${id} (${reason})`).join(", ") || "none"}`,
      );
    }
    for (const f of result.findings)
      console.log(
        `\n${severityLabel(f.severity, shouldColor(process.stdout.isTTY, process.env))} ${f.id}: ${f.description}${f.location ? ` (${f.location.path}:${f.location.line})` : ""}\n${f.rationale ? `  Why: ${f.rationale}\n` : ""}  ${f.remedy}`,
      );
  }
  if (result.failed.length) {
    console.error(`Checks failed to execute: ${result.failed.join(", ")}`);
    process.exitCode = 2;
  } else if (
    result.findings.some(
      (f) => f.severity === "error" || (strict && f.severity === "warning"),
    )
  )
    process.exitCode = 1;
}
function readSnapshot(): unknown {
  const input = Buffer.alloc(MAX_SNAPSHOT_BYTES + 1);
  let length = 0;
  while (length < input.length) {
    const count = readSync(0, input, length, input.length - length, null);
    if (!count) break;
    length += count;
  }
  if (length > MAX_SNAPSHOT_BYTES) throw new Error("Snapshot is too large.");
  return JSON.parse(
    new TextDecoder("utf-8", { fatal: true }).decode(input.subarray(0, length)),
  );
}
main();
