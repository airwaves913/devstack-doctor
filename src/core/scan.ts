import {
  closeSync,
  constants,
  fstatSync,
  lstatSync,
  openSync,
  opendirSync,
  readSync,
} from "node:fs";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import { checks } from "../checks/index.js";
import { detectTechnologies } from "./technology.js";
import type { Check, Finding, PathStatus, SkipReason } from "./types.js";

const MAX_FILE_BYTES = 1024 * 1024;
export interface ScanOptions {
  checks?: readonly Check[];
  framework?: "nextjs";
}
export function scan(root: string, options: ScanOptions = {}) {
  const base = resolve(root);
  try {
    if (!lstatSync(base).isDirectory()) throw new Error();
  } catch {
    throw new Error("Project directory is unavailable or is not a directory.");
  }
  const available = options.checks ?? checks;
  if (new Set(available.map((c) => c.id)).size !== available.length)
    throw new Error("Check IDs must be unique.");
  type CachedRead = { value: string } | { issue: SkipReason };
  const cache = new Map<string, CachedRead>();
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
  const noteStatus = (state: PathStatus) => {
    if (state === "missing") noteSkip("missing_input");
    else if (state === "unavailable") noteSkip("unavailable_input");
  };
  const inspect = (
    p: string,
    kind?: "file" | "directory",
  ): { status: PathStatus; path?: string } => {
    if (isAbsolute(p)) return { status: "unavailable" };
    const full = resolve(base, p),
      rel = relative(base, full);
    if (!rel || rel === ".." || rel.startsWith(".." + sep) || isAbsolute(rel))
      return { status: "unavailable" };
    let current = base;
    try {
      const parts = rel.split(sep);
      for (const [index, part] of parts.entries()) {
        current = join(current, part);
        const st = lstatSync(current);
        if (
          st.isSymbolicLink() ||
          (index < parts.length - 1 && !st.isDirectory())
        )
          return { status: "unavailable" };
      }
      if (kind) {
        const st = lstatSync(full);
        if (
          (kind === "file" && !st.isFile()) ||
          (kind === "directory" && !st.isDirectory())
        )
          return { status: "unavailable" };
      }
      return { status: "present", path: full };
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      return {
        status: code === "ENOENT" ? "missing" : "unavailable",
      };
    }
  };
  const status = (p: string, kind?: "file" | "directory") => {
    const state = inspect(p, kind).status;
    noteStatus(state);
    return state;
  };
  const has = (p: string) => status(p) === "present";
  const read = (p: string): string | undefined => {
    const prior = cache.get(p);
    if (prior) {
      if ("issue" in prior) {
        noteSkip(prior.issue);
        return;
      }
      return prior.value;
    }
    let entry: CachedRead, fd: number | undefined;
    try {
      const inspected = inspect(p, "file");
      if (inspected.status !== "present" || !inspected.path) {
        entry = {
          issue:
            inspected.status === "missing"
              ? "missing_input"
              : "unavailable_input",
        };
      } else {
        // O_NONBLOCK prevents a swapped FIFO from hanging before fstat on POSIX.
        fd = openSync(
          inspected.path,
          constants.O_RDONLY |
            (constants.O_NOFOLLOW || 0) |
            (constants.O_NONBLOCK || 0),
        );
        const stat = fstatSync(fd);
        if (!stat.isFile()) entry = { issue: "unavailable_input" };
        else if (stat.size > MAX_FILE_BYTES)
          entry = { issue: "limit_exceeded" };
        else {
          const buffer = Buffer.allocUnsafe(MAX_FILE_BYTES + 1);
          let length = 0,
            count = 0;
          do {
            count = readSync(fd, buffer, length, buffer.length - length, null);
            length += count;
          } while (count > 0 && length < buffer.length);
          entry =
            length <= MAX_FILE_BYTES
              ? { value: buffer.toString("utf8", 0, length) }
              : { issue: "limit_exceeded" };
        }
      }
    } catch {
      entry = { issue: "unavailable_input" };
    } finally {
      if (fd !== undefined) closeSync(fd);
    }
    cache.set(p, entry);
    if ("issue" in entry) {
      noteSkip(entry.issue);
      return;
    }
    return entry.value;
  };
  const list = (path: string): string[] | undefined => {
    const inspected = inspect(path, "directory");
    if (inspected.status !== "present" || !inspected.path) {
      noteStatus(inspected.status);
      return;
    }
    try {
      const handle = opendirSync(inspected.path);
      try {
        const names: string[] = [];
        let entry;
        while ((entry = handle.readSync()) !== null) {
          names.push(entry.name);
          if (names.length > 128) {
            noteSkip("limit_exceeded");
            return;
          }
        }
        return names.sort();
      } finally {
        handle.closeSync();
      }
    } catch {
      noteSkip("unavailable_input");
      return;
    }
  };
  let configExists = false;
  try {
    lstatSync(join(base, ".devstack-doctor.json"));
    configExists = true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT")
      throw new Error("Cannot inspect project configuration.", {
        cause: error,
      });
  }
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
            isAbsolute(path) ||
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
