import { checks } from "../checks/index.js";
import { detectTechnologies } from "./technology.js";
import { prepareSnapshot, validSnapshotPath } from "./snapshot.js";
import type { Check, Finding, PathStatus, SkipReason } from "./types.js";

export interface ScanOptions {
  checks?: readonly Check[];
  framework?: "nextjs";
}

export function scan(input: unknown, options: ScanOptions = {}) {
  const snapshot = prepareSnapshot(input);
  const available = options.checks ?? checks;
  if (new Set(available.map((c) => c.id)).size !== available.length)
    throw new Error("Check IDs must be unique.");
  const priorities: SkipReason[] = [
    "limit_exceeded",
    "unavailable_input",
    "invalid_input",
    "unsupported_input",
    "missing_input",
    "not_applicable_or_unknown",
  ];
  let observations: Set<SkipReason> | undefined;
  const noteSkip = (reason: SkipReason) => {
    if (priorities.includes(reason)) observations?.add(reason);
  };
  const lookup = (path: string) => {
    if (!validSnapshotPath(path)) return { kind: "unavailable" } as const;
    const parts = path.split("/");
    for (let i = 1; i < parts.length; i++) {
      const parent = snapshot.get(parts.slice(0, i).join("/"));
      if (parent && parent.kind !== "directory")
        return { kind: "unavailable" } as const;
    }
    return snapshot.get(path);
  };
  const status = (p: string, kind?: "file" | "directory"): PathStatus => {
    const entry = lookup(p);
    if (!entry) {
      noteSkip("missing_input");
      return "missing";
    }
    if (
      entry.kind === "unavailable" ||
      (kind && kind !== (entry.kind === "oversized" ? "file" : entry.kind))
    ) {
      noteSkip("unavailable_input");
      return "unavailable";
    }
    return "present";
  };
  const has = (p: string) => status(p) === "present";
  const read = (p: string): string | undefined => {
    const entry = lookup(p);
    if (entry?.kind === "file") return entry.text;
    noteSkip(
      entry?.kind === "oversized"
        ? "limit_exceeded"
        : entry
          ? "unavailable_input"
          : "missing_input",
    );
  };
  const list = (path: string): string[] | undefined => {
    if (status(path, "directory") !== "present") return;
    const prefix = path + "/";
    const names = [];
    for (const key of snapshot.keys()) {
      if (!key.startsWith(prefix)) continue;
      const name = key.slice(prefix.length);
      if (name.includes("/")) continue;
      names.push(name);
      if (names.length > 128) {
        noteSkip("limit_exceeded");
        return;
      }
    }
    return names.sort();
  };
  const configExists = snapshot.has(".devstack-doctor.json");
  let excludedIds: string[] = [];
  if (configExists) {
    try {
      const content = read(".devstack-doctor.json");
      if (content === undefined) throw new Error();
      const config: unknown = JSON.parse(content);
      if (!config || typeof config !== "object" || Array.isArray(config))
        throw new Error();
      const obj = config as Record<string, unknown>;
      if (
        obj.version !== 1 ||
        !Array.isArray(obj.exclude) ||
        Object.keys(obj).some((k) => k !== "version" && k !== "exclude")
      )
        throw new Error();
      const validIds = new Set([...checks, ...available].map((c) => c.id));
      if (
        obj.exclude.some((id) => typeof id !== "string" || !validIds.has(id)) ||
        new Set(obj.exclude).size !== obj.exclude.length
      )
        throw new Error();
      excludedIds = obj.exclude as string[];
    } catch {
      throw new Error(
        "Invalid or unreadable .devstack-doctor.json configuration.",
      );
    }
  }
  const selected = available.filter((c) => !excludedIds.includes(c.id));
  let pkg: Record<string, unknown> | undefined;
  try {
    const v: unknown = JSON.parse(
      (read("package.json") ?? "").replace(/^\uFEFF/, ""),
    );
    if (v && typeof v === "object" && !Array.isArray(v))
      pkg = v as Record<string, unknown>;
  } catch {
    /* invalid JSON is handled by a check */
  }
  const ctx = {
    status,
    has,
    read,
    list,
    noteSkip,
    pkg,
    framework: options.framework,
  };
  const findings: Finding[] = [],
    failed: string[] = [],
    passedIds: string[] = [],
    skippedIds: string[] = [],
    skippedDetails: Array<{ id: string; reason: SkipReason }> = [];
  for (const c of selected) {
    try {
      observations = new Set();
      const result = c.run(ctx);
      if (result === null) {
        skippedIds.push(c.id);
        skippedDetails.push({
          id: c.id,
          reason:
            priorities.find((reason) => observations?.has(reason)) ??
            "not_applicable_or_unknown",
        });
      } else if (
        result === true ||
        (typeof result === "object" && result !== null)
      ) {
        let location: { path: string; line: number } | undefined;
        if (result !== true) {
          const { path, line } = result;
          if (
            typeof path !== "string" ||
            path.includes("\\") ||
            path
              .split("/")
              .some((part) => !part || part === "." || part === "..") ||
            !validSnapshotPath(path) ||
            [...path].some(
              (ch) => ch.charCodeAt(0) < 32 || ch.charCodeAt(0) === 127,
            ) ||
            !Number.isSafeInteger(line) ||
            line < 1
          )
            throw new Error("Invalid location");
          // Reject malformed Unicode before a reporter URI-encodes the path.
          try {
            path.split("/").forEach(encodeURIComponent);
          } catch {
            throw new Error("Invalid location");
          }
          const text = read(path);
          if (text === undefined || line > text.split(/\r\n|\r|\n/).length)
            throw new Error("Invalid location");
          location = { path, line };
        }
        findings.push({
          id: c.id,
          description: c.description,
          severity: c.severity,
          remedy: c.remedy,
          ...(c.rationale ? { rationale: c.rationale } : {}),
          ...(location ? { location } : {}),
        });
      } else if (result === false) passedIds.push(c.id);
      else failed.push(c.id);
    } catch {
      failed.push(c.id);
    } finally {
      observations = undefined;
    }
  }
  const severityOrder = { error: 0, warning: 1, recommendation: 2 } as const;
  findings.sort(
    (a, b) => severityOrder[a.severity] - severityOrder[b.severity],
  );
  const counts = {
    errors: findings.filter((f) => f.severity === "error").length,
    warnings: findings.filter((f) => f.severity === "warning").length,
    recommendations: findings.filter((f) => f.severity === "recommendation")
      .length,
  };
  return {
    version: "0.1.0",
    checks: selected.length,
    executed: passedIds.length + findings.length,
    counts,
    technologies: detectTechnologies(ctx),
    framework: options.framework ?? null,
    excludedIds,
    passed: passedIds.length,
    skipped: skippedIds.length,
    passedIds,
    skippedIds,
    skippedDetails,
    failed,
    score: Math.max(
      0,
      100 -
        findings.reduce(
          (n, f) =>
            n + { error: 15, warning: 5, recommendation: 1 }[f.severity],
          0,
        ),
    ),
    findings,
  };
}
