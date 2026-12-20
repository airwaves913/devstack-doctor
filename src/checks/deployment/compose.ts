import { LineCounter, isNode, parseDocument } from "yaml";
import type { Check, Context, FindingLocation } from "../../core/types.js";

type Result =
  | { kind: "skip" }
  | { kind: "invalid"; location?: FindingLocation }
  | {
      kind: "valid";
      value: Record<string, unknown>;
      path: string;
      doc: ReturnType<typeof parseDocument>;
      lines: LineCounter;
    };
const object = (value: unknown): Record<string, unknown> | undefined =>
  value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
function position(
  path: string,
  lines: LineCounter,
  offset: number | undefined,
): FindingLocation | undefined {
  if (offset === undefined || offset < 0) return;
  const line = lines.linePos(offset).line;
  return line > 0 ? { path, line } : undefined;
}
function compose(c: Context): Result {
  const paths = [
    "compose.yaml",
    "compose.yml",
    "docker-compose.yaml",
    "docker-compose.yml",
  ];
  for (const path of paths) {
    const state = c.status(path, "file");
    if (state === "unavailable") return { kind: "skip" };
    if (state === "missing") continue;
    const text = c.read(path);
    if (text === undefined) return { kind: "skip" };
    if (Buffer.byteLength(text, "utf8") > 262144) {
      c.noteSkip("limit_exceeded");
      return { kind: "skip" };
    }
    try {
      const lines = new LineCounter();
      const doc = parseDocument(text, { uniqueKeys: true, lineCounter: lines });
      if (doc.errors.length) {
        c.noteSkip("invalid_input");
        return {
          kind: "invalid",
          location: position(path, lines, doc.errors[0].pos[0]),
        };
      }
      if (doc.warnings.length) {
        c.noteSkip("unsupported_input");
        return { kind: "skip" };
      }
      const value = object(doc.toJS({ maxAliasCount: 0 }));
      if (!value) {
        c.noteSkip("invalid_input");
        return {
          kind: "invalid",
          location: position(
            path,
            lines,
            isNode(doc.contents) ? doc.contents.range?.[0] : undefined,
          ),
        };
      }
      return { kind: "valid", value, path, doc, lines };
    } catch {
      c.noteSkip("unsupported_input");
      return { kind: "skip" };
    }
  }
  return { kind: "skip" };
}
function location(
  parsed: Extract<Result, { kind: "valid" }>,
  keys: Array<string | number>,
): FindingLocation | true {
  const node: unknown = parsed.doc.getIn(keys, true);
  return (
    position(
      parsed.path,
      parsed.lines,
      isNode(node) ? node.range?.[0] : undefined,
    ) ?? true
  );
}
const services = (value: Record<string, unknown>) =>
  Object.entries(object(value.services) ?? {}).flatMap(([name, value]) => {
    const service = object(value);
    return service ? [{ name, service }] : [];
  });
export const composeChecks: Check[] = [
  {
    id: "COMPOSE-001",
    description:
      "Docker Compose configuration is invalid YAML or not an object",
    severity: "error",
    remedy: "Correct the Compose YAML syntax and use a configuration object.",
    run: (c) => {
      const parsed = compose(c);
      return parsed.kind === "skip"
        ? null
        : parsed.kind === "invalid"
          ? (parsed.location ?? true)
          : false;
    },
  },
  {
    id: "DOCKER-006",
    description: "Docker Compose enables privileged mode",
    severity: "warning",
    remedy: "Remove privileged mode or document why it is necessary.",
    run: (c) => {
      const parsed = compose(c);
      if (parsed.kind !== "valid") return null;
      for (const { name, service } of services(parsed.value)) {
        if (service.privileged === true)
          return location(parsed, ["services", name, "privileged"]);
      }
      return false;
    },
  },
  {
    id: "POSTGRES-001",
    description: "A PostgreSQL Compose service enables trust authentication",
    severity: "warning",
    remedy:
      "Use password authentication and restrict network access to the database.",
    run: (c) => {
      const parsed = compose(c);
      if (parsed.kind !== "valid") return null;
      for (const { name, service } of services(parsed.value)) {
        if (
          typeof service.image !== "string" ||
          !/^(?:docker\.io\/)?(?:library\/)?postgres(?=[:@]|$)/.test(
            service.image,
          )
        )
          continue;
        const env = service.environment;
        if (Array.isArray(env)) {
          const index = env.findIndex(
            (item) =>
              typeof item === "string" &&
              /^POSTGRES_HOST_AUTH_METHOD=trust$/.test(item),
          );
          if (index >= 0)
            return location(parsed, ["services", name, "environment", index]);
        } else if (object(env)?.POSTGRES_HOST_AUTH_METHOD === "trust") {
          return location(parsed, [
            "services",
            name,
            "environment",
            "POSTGRES_HOST_AUTH_METHOD",
          ]);
        }
      }
      return false;
    },
  },
];
