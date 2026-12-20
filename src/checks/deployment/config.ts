import { parse as parseJsonc, type ParseError } from "jsonc-parser";
import type { Check, Context } from "../../core/types.js";

function jsonObject(
  c: Context,
  path: string,
  comments: boolean,
): boolean | null {
  const text = c.read(path);
  if (text === undefined) return null;
  try {
    let value: unknown;
    if (comments) {
      const errors: ParseError[] = [];
      value = parseJsonc(text.replace(/^\uFEFF/, ""), errors, {
        allowTrailingComma: true,
      });
      if (errors.length) return false;
    } else value = JSON.parse(text.replace(/^\uFEFF/, ""));
    return value !== null && typeof value === "object" && !Array.isArray(value);
  } catch {
    return false;
  }
}

export const deploymentConfigChecks: Check[] = [
  {
    id: "VERCEL-001",
    description: "vercel.json is invalid JSON or not an object",
    severity: "error",
    remedy: "Correct the JSON syntax and use a configuration object.",
    run: (c) => {
      const valid = jsonObject(c, "vercel.json", false);
      return valid === null ? null : !valid;
    },
  },
  {
    id: "CF-001",
    description: "Wrangler JSON configuration is invalid or not an object",
    severity: "error",
    remedy: "Correct the Wrangler JSON configuration syntax and use an object.",
    run: (c) => {
      const candidates = ["wrangler.json", "wrangler.jsonc"];
      const states = candidates.map((path) => c.status(path, "file"));
      if (
        states.includes("unavailable") ||
        states.filter((s) => s === "present").length !== 1
      )
        return null;
      const valid = jsonObject(c, candidates[states.indexOf("present")], true);
      return valid === null ? null : !valid;
    },
  },
];
