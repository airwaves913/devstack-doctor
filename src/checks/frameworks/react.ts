import { findNodeAtLocation, parseTree } from "jsonc-parser";
import type { Check } from "../../core/types.js";

/** Only compare simple, bounded versions; complex ranges are deliberately skipped. */
function major(value: unknown): number | undefined {
  if (typeof value !== "string") return;
  const match = /^(?:\^|~)?([1-9][0-9]{0,5})\.[0-9]+\.[0-9]+$/.exec(value);
  return match ? Number(match[1]) : undefined;
}
export const reactChecks: Check[] = [
  {
    id: "REACT-001",
    description: "React and React DOM declare different major versions",
    severity: "warning",
    remedy:
      "Review React and React DOM compatibility and align their declared versions where appropriate.",
    run: (c) => {
      const dependencies = c.pkg?.dependencies;
      if (
        !dependencies ||
        typeof dependencies !== "object" ||
        Array.isArray(dependencies)
      )
        return null;
      const values = dependencies as Record<string, unknown>;
      const react = major(values.react),
        dom = major(values["react-dom"]);
      if (react === undefined || dom === undefined) {
        if (
          typeof values.react === "string" &&
          typeof values["react-dom"] === "string"
        )
          c.noteSkip("unsupported_input");
        return null;
      }
      if (react === dom) return false;
      const text = c.read("package.json");
      if (text === undefined) return true;
      const source = text.replace(/^\uFEFF/, "");
      const root = parseTree(source);
      const node = root
        ? findNodeAtLocation(root, ["dependencies", "react-dom"])
        : undefined;
      return node
        ? {
            path: "package.json",
            line: source.slice(0, node.offset).split(/\r\n|\r|\n/).length,
          }
        : true;
    },
  },
];
