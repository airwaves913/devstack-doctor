import { parseTree, type ParseError } from "jsonc-parser";
import type { Check, Context, FindingLocation } from "../../core/types.js";

function invalidJson(
  c: Context,
  path: string,
  comments: boolean,
): boolean | null | FindingLocation {
  const text = c.read(path);
  if (text === undefined) return null;
  const source = text.replace(/^\uFEFF/, "");
  if (!comments) {
    try {
      const value: unknown = JSON.parse(source);
      if (value !== null && typeof value === "object" && !Array.isArray(value))
        return false;
    } catch {
      /* Locate the syntax error below without exposing its contents. */
    }
  }
  const errors: ParseError[] = [];
  const node = parseTree(source, errors, {
    allowTrailingComma: comments,
    disallowComments: !comments,
  });
  if (comments && errors.length === 0 && node?.type === "object") return false;
  // If the parsers disagree on invalid strict JSON, preserve the finding but do not guess a line.
  if (!comments && errors.length === 0 && node?.type === "object") return true;
  const offset = errors[0]?.offset ?? node?.offset ?? 0;
  return { path, line: source.slice(0, offset).split(/\r\n|\r|\n/).length };
}

export const deploymentConfigChecks: Check[] = [
  {
    id: "VERCEL-001",
    description: "vercel.json is invalid JSON or not an object",
    severity: "error",
    remedy: "Correct the JSON syntax and use a configuration object.",
    run: (c) => invalidJson(c, "vercel.json", false),
  },
  {
    id: "CF-001",
    description: "Wrangler JSON configuration is invalid or not an object",
    severity: "error",
    remedy: "Correct the Wrangler JSON configuration syntax and use an object.",
    run: (c) => {
      const candidates = ["wrangler.json", "wrangler.jsonc"];
      const states = candidates.map((path) => c.status(path, "file"));
      if (states.includes("unavailable")) return null;
      const present = states.filter((s) => s === "present").length;
      if (present !== 1) {
        if (present > 1) c.noteSkip("unsupported_input");
        return null;
      }
      return invalidJson(c, candidates[states.indexOf("present")], true);
    },
  },
];
