import { parse, TomlError } from "smol-toml";
import type { Check, Context } from "../../core/types.js";

/** A bounded syntax check. Parser limits and unreadable content are not syntax errors. */
function invalidToml(c: Context, path: string): boolean | null {
  const text = c.read(path);
  if (text === undefined) return null;
  if (Buffer.byteLength(text, "utf8") > 262144) {
    c.noteSkip("limit_exceeded");
    return null;
  }
  try {
    parse(text.replace(/^\uFEFF/, ""), {
      maxDepth: 64,
      integersAsBigInt: true,
      unsafeKeyBehaviour: "drop",
    });
    return false;
  } catch (error) {
    if (
      error instanceof TomlError &&
      error.message.includes("excessively nested structures")
    ) {
      c.noteSkip("limit_exceeded");
      return null;
    }
    if (!(error instanceof TomlError)) {
      c.noteSkip("unsupported_input");
      return null;
    }
    return true;
  }
}
export const tomlChecks: Check[] = [
  {
    id: "PY-002",
    description: "pyproject.toml has invalid TOML syntax",
    severity: "error",
    remedy: "Correct the TOML syntax in pyproject.toml.",
    run: (c) => invalidToml(c, "pyproject.toml"),
  },
  {
    id: "SUPABASE-002",
    description: "Supabase configuration has invalid TOML syntax",
    severity: "error",
    remedy: "Correct the TOML syntax in supabase/config.toml.",
    run: (c) => invalidToml(c, "supabase/config.toml"),
  },
  {
    id: "CF-002",
    description: "Wrangler TOML configuration has invalid syntax",
    severity: "error",
    remedy: "Correct the TOML syntax in wrangler.toml.",
    run: (c) => {
      // Do not guess which configuration Wrangler uses when JSON alternatives are present or inaccessible.
      if (
        ["wrangler.json", "wrangler.jsonc"].some(
          (path) => c.status(path, "file") !== "missing",
        )
      ) {
        c.noteSkip("unsupported_input");
        return null;
      }
      return invalidToml(c, "wrangler.toml");
    },
  },
];
