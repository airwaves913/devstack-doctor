import { parse as parseJs } from "acorn";
import { findNodeAtLocation, parseTree } from "jsonc-parser";
import type { Check, Context, FindingLocation } from "../../core/types.js";

type Obj = Record<string, unknown>;
const obj = (value: unknown): Obj | undefined =>
  value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Obj)
    : undefined;
const staticKey = (value: unknown): string | undefined => {
  const node = obj(value);
  if (node?.type === "Identifier" && typeof node.name === "string")
    return node.name;
  if (node?.type === "Literal" && typeof node.value === "string")
    return node.value;
  return;
};
type PropertyResult =
  | { kind: "found"; property: Obj }
  | { kind: "absent" }
  | { kind: "unsupported" };
function property(node: unknown, name: string): PropertyResult {
  const expression = obj(node);
  if (
    expression?.type !== "ObjectExpression" ||
    !Array.isArray(expression.properties)
  )
    return { kind: "unsupported" };
  let found: Obj | undefined;
  for (const raw of expression.properties) {
    const prop = obj(raw);
    if (
      prop?.type !== "Property" ||
      prop.computed ||
      prop.method ||
      prop.kind !== "init"
    )
      return { kind: "unsupported" };
    const key = staticKey(prop.key);
    if (key === undefined) return { kind: "unsupported" };
    if (key === name) {
      if (found) return { kind: "unsupported" };
      found = prop;
    }
  }
  return found ? { kind: "found", property: found } : { kind: "absent" };
}
function configuration(node: unknown): Obj | undefined {
  const program = obj(node);
  if (program?.type !== "Program" || !Array.isArray(program.body)) return;
  const body = program.body
    .map(obj)
    .filter(
      (statement) =>
        !(
          statement?.type === "ExpressionStatement" &&
          typeof statement.directive === "string"
        ),
    );
  if (body.length !== 1) return;
  const statement = body[0];
  if (statement?.type === "ExportDefaultDeclaration")
    return obj(statement.declaration);
  if (statement?.type !== "ExpressionStatement") return;
  const expression = obj(statement.expression),
    left = obj(expression?.left),
    receiver = obj(left?.object),
    field = obj(left?.property);
  if (
    expression?.type !== "AssignmentExpression" ||
    expression.operator !== "=" ||
    left?.type !== "MemberExpression" ||
    left.computed ||
    receiver?.type !== "Identifier" ||
    receiver.name !== "module" ||
    field?.type !== "Identifier" ||
    field.name !== "exports"
  )
    return;
  return obj(expression.right);
}
function jsFinding(
  c: Context,
  path: string,
  text: string,
): boolean | null | FindingLocation {
  let program: unknown;
  try {
    program = parseJs(text, {
      ecmaVersion: "latest",
      sourceType: "module",
      locations: true,
    });
  } catch (error) {
    c.noteSkip(
      error instanceof SyntaxError ? "invalid_input" : "unsupported_input",
    );
    return null;
  }
  const config = configuration(program);
  if (!config) {
    c.noteSkip("unsupported_input");
    return null;
  }
  const plugins = property(config, "plugins");
  if (plugins.kind === "unsupported") {
    c.noteSkip("unsupported_input");
    return null;
  }
  if (plugins.kind === "absent") return false;
  const plugin = property(plugins.property.value, "tailwindcss");
  if (plugin.kind === "unsupported") {
    c.noteSkip("unsupported_input");
    return null;
  }
  if (plugin.kind === "absent") return false;
  const value = obj(plugin.property.value);
  if (value?.type === "Literal" && value.value === false) return false;
  if (!(
    value?.type === "ObjectExpression" ||
    (value?.type === "Literal" && value.value === null)
  )) {
    c.noteSkip("unsupported_input");
    return null;
  }
  const position = obj(obj(plugin.property.key)?.loc)?.start;
  const line = obj(position)?.line;
  return typeof line === "number" ? { path, line } : true;
}
function jsonFinding(
  c: Context,
  path: string,
  text: string,
): boolean | null | FindingLocation {
  const source = text.replace(/^\uFEFF/, "");
  let config: Obj | undefined;
  try {
    config = obj(JSON.parse(source));
  } catch {
    c.noteSkip("invalid_input");
    return null;
  }
  if (!config) {
    c.noteSkip("unsupported_input");
    return null;
  }
  const root = parseTree(source);
  const uniqueKeys = (node: ReturnType<typeof parseTree>): boolean => {
    if (!node || node.type !== "object") return false;
    const keys = new Set<string>();
    for (const entry of node.children ?? []) {
      const key = entry.children?.[0]?.value;
      if (typeof key !== "string" || keys.has(key)) return false;
      keys.add(key);
    }
    return true;
  };
  if (!uniqueKeys(root)) {
    c.noteSkip("unsupported_input");
    return null;
  }
  if (!Object.hasOwn(config, "plugins")) return false;
  const plugins = obj(config.plugins);
  if (!plugins) {
    c.noteSkip("unsupported_input");
    return null;
  }
  if (!uniqueKeys(root ? findNodeAtLocation(root, ["plugins"]) : undefined)) {
    c.noteSkip("unsupported_input");
    return null;
  }
  if (!Object.hasOwn(plugins, "tailwindcss")) return false;
  const value = plugins.tailwindcss;
  if (value === false) return false;
  if (!(value === null || obj(value))) {
    c.noteSkip("unsupported_input");
    return null;
  }
  const node = root
    ? findNodeAtLocation(root, ["plugins", "tailwindcss"])
    : undefined;
  const offset = node?.parent?.children?.[0]?.offset ?? node?.offset;
  return offset === undefined
    ? true
    : { path, line: source.slice(0, offset).split(/\r\n|\r|\n/).length };
}
export const tailwindChecks: Check[] = [
  {
    id: "TAILWIND-001",
    description:
      "A static PostCSS configuration loads the old Tailwind plugin with Tailwind CSS 4",
    severity: "warning",
    remedy:
      "If this configuration is used, replace the tailwindcss PostCSS plugin with @tailwindcss/postcss and review the Tailwind upgrade guide.",
    run: (c) => {
      const dep = obj(c.pkg?.dependencies)?.tailwindcss,
        dev = obj(c.pkg?.devDependencies)?.tailwindcss;
      if (dep === undefined && dev === undefined) return null;
      if (dep !== undefined && dev !== undefined && dep !== dev) {
        c.noteSkip("unsupported_input");
        return null;
      }
      const version = dep ?? dev;
      if (typeof version !== "string") {
        c.noteSkip("unsupported_input");
        return null;
      }
      const match = /^(?:\^|~)?([1-9][0-9]{0,5})\.[0-9]+\.[0-9]+$/.exec(
        version,
      );
      if (!match) {
        c.noteSkip("unsupported_input");
        return null;
      }
      if (match[1] !== "4") return null;
      const paths = [
        "postcss.config.js",
        "postcss.config.cjs",
        "postcss.config.mjs",
        ".postcssrc.json",
      ];
      const states = paths.map((path) => c.status(path, "file"));
      if (states.includes("unavailable")) return null;
      const present = states.filter((state) => state === "present").length;
      if (present !== 1) {
        if (present > 1) c.noteSkip("unsupported_input");
        return null;
      }
      const path = paths[states.indexOf("present")],
        text = c.read(path);
      if (text === undefined) return null;
      if (Buffer.byteLength(text, "utf8") > 131072) {
        c.noteSkip("limit_exceeded");
        return null;
      }
      return path.endsWith(".json")
        ? jsonFinding(c, path, text)
        : jsFinding(c, path, text);
    },
  },
];
