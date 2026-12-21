import { resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { checks, type scan } from "./core.js";
import type { Finding } from "./core/types.js";
type Report = ReturnType<typeof scan>;
const levels = {
  error: "error",
  warning: "warning",
  recommendation: "note",
} as const;
const escape = (s: string) =>
  s.replace(/[\\`*_{}[\]<>|]/g, "\\$&").replace(/[\r\n]+/g, " ");
const count = (value: number, noun: string) =>
  `${value} ${noun}${value === 1 ? "" : "s"}`;
export function markdown(report: Report): string {
  const lines = [
    "# DevStack Doctor report",
    "",
    `Health score: **${report.score}/100**`,
    "",
    `Checks: ${report.checks} · Executed: ${report.executed} · Passed: ${report.passed} · Findings: ${report.findings.length} · Skipped: ${report.skipped} · Failed: ${report.failed.length}`,
    "",
    `Findings: ${count(report.counts.errors, "error")} · ${count(report.counts.warnings, "warning")} · ${count(report.counts.recommendations, "recommendation")}`,
    "",
    `Technologies: ${report.technologies.map(escape).join(", ") || "none detected"}`,
    "",
    `Framework selection: ${report.framework ?? "automatic"}`,
    "",
    `Excluded rules: ${report.excludedIds.map(escape).join(", ") || "none"}`,
    "",
    "## Findings",
    "",
  ];
  if (!report.findings.length) lines.push("No findings.");
  else
    for (const f of report.findings)
      lines.push(
        `### ${escape(f.id)} — ${escape(f.severity)}`,
        "",
        escape(f.description),
        "",
        ...(f.rationale ? [`**Why:** ${escape(f.rationale)}`, ""] : []),
        ...(f.location
          ? [`**Location:** ${escape(f.location.path)}:${f.location.line}`, ""]
          : []),
        `**Remedy:** ${escape(f.remedy)}`,
        "",
      );
  if (report.skippedDetails?.length) {
    lines.push("", "## Skipped checks", "");
    for (const { id, reason } of report.skippedDetails)
      lines.push(`- ${escape(id)}: ${escape(reason)}`);
  }
  return lines.join("\n") + "\n";
}
export function sarif(report: Report, root?: string): object {
  const hasLocations = report.findings.some((f) => f.location);
  // Findings carry the actual rule metadata, including for trusted custom checks
  // that reuse an ID from the built-in registry in a custom-only scan.
  const rules = new Map<string, Finding>(
    checks.map((check) => [check.id, check]),
  );
  for (const finding of report.findings) rules.set(finding.id, finding);
  return {
    version: "2.1.0",
    $schema: "https://json.schemastore.org/sarif-2.1.0.json",
    runs: [
      {
        tool: {
          driver: {
            name: "DevStack Doctor",
            version: report.version,
            informationUri: "https://github.com/airwaves913/devstack-doctor",
            rules: [...rules.values()].map((c) => ({
              id: c.id,
              shortDescription: { text: c.description },
              fullDescription: { text: c.rationale ?? c.description },
              help: { text: c.remedy },
              defaultConfiguration: { level: levels[c.severity] },
            })),
          },
        },
        ...(hasLocations && root !== undefined
          ? {
              originalUriBaseIds: {
                "%SRCROOT%": { uri: pathToFileURL(resolve(root) + sep).href },
              },
            }
          : {}),
        results: report.findings.map((f) => ({
          ruleId: f.id,
          level: levels[f.severity],
          message: { text: `${f.description} ${f.remedy}` },
          ...(f.location
            ? {
                locations: [
                  {
                    physicalLocation: {
                      artifactLocation: {
                        uri: f.location.path
                          .split("/")
                          .map(encodeURIComponent)
                          .join("/"),
                        ...(root !== undefined
                          ? { uriBaseId: "%SRCROOT%" }
                          : {}),
                      },
                      region: { startLine: f.location.line },
                    },
                  },
                ],
              }
            : {}),
        })),
        properties: {
          healthScore: report.score,
          checks: report.checks,
          executed: report.executed,
          counts: report.counts,
          passed: report.passed,
          skipped: report.skipped,
          skippedDetails: report.skippedDetails,
          failed: report.failed,
          technologies: report.technologies,
          framework: report.framework,
          excludedIds: report.excludedIds,
        },
      },
    ],
  };
}
