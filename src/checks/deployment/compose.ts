import { parseDocument } from "yaml";
import type { Check, Context } from "../../core/types.js";

type Result =
  | { kind: "skip" | "invalid" }
  | { kind: "valid"; value: Record<string, unknown> };
const object = (value: unknown): Record<string, unknown> | undefined =>
  value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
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
    if (text === undefined || Buffer.byteLength(text, "utf8") > 262144)
      return { kind: "skip" };
    try {
      const doc = parseDocument(text, { uniqueKeys: true });
      if (doc.errors.length) return { kind: "invalid" };
      if (doc.warnings.length) return { kind: "skip" };
      const value = object(doc.toJS({ maxAliasCount: 0 }));
      return value ? { kind: "valid", value } : { kind: "invalid" };
    } catch {
      return { kind: "skip" };
    }
  }
  return { kind: "skip" };
}
const services = (value: Record<string, unknown>) =>
  Object.values(object(value.services) ?? {})
    .map(object)
    .filter((v): v is Record<string, unknown> => v !== undefined);
export const composeChecks: Check[] = [
  {
    id: "COMPOSE-001",
    description:
      "Docker Compose configuration is invalid YAML or not an object",
    severity: "error",
    remedy: "Correct the Compose YAML syntax and use a configuration object.",
    run: (c) => {
      const parsed = compose(c);
      return parsed.kind === "skip" ? null : parsed.kind === "invalid";
    },
  },
  {
    id: "DOCKER-006",
    description: "Docker Compose enables privileged mode",
    severity: "warning",
    remedy: "Remove privileged mode or document why it is necessary.",
    run: (c) => {
      const parsed = compose(c);
      return parsed.kind !== "valid"
        ? null
        : services(parsed.value).some((service) => service.privileged === true);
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
      return services(parsed.value).some((service) => {
        if (
          typeof service.image !== "string" ||
          !/^(?:docker\.io\/)?(?:library\/)?postgres(?=[:@]|$)/.test(
            service.image,
          )
        )
          return false;
        const env = service.environment;
        if (Array.isArray(env))
          return env.some(
            (item) =>
              typeof item === "string" &&
              /^POSTGRES_HOST_AUTH_METHOD=trust$/.test(item),
          );
        return object(env)?.POSTGRES_HOST_AUTH_METHOD === "trust";
      });
    },
  },
];
