import { tailwindChecks } from "./frameworks/tailwind.js";
import { gitEnvironmentChecks } from "./security/git-environment.js";
import { reactChecks } from "./frameworks/react.js";
import { rationales } from "./rationales.js";
import { finalStageUser } from "./deployment/dockerfile.js";
import { tomlChecks } from "./deployment/toml.js";
import { deploymentConfigChecks } from "./deployment/config.js";
import { composeChecks } from "./deployment/compose.js";
import { environmentSecurityChecks } from "./security/environment.js";
import { parseTree, type ParseError } from "jsonc-parser";
import { parseDocument } from "yaml";
import ignore from "ignore";
import type { Check, Context, Severity } from "../core/types.js";
const check = (
  id: string,
  description: string,
  severity: Severity,
  remedy: string,
  run: Check["run"],
): Check => ({ id, description, severity, remedy, run });
const scripts = (c: Context) =>
  (c.pkg?.scripts && typeof c.pkg.scripts === "object"
    ? c.pkg.scripts
    : {}) as Record<string, unknown>;
const textCheck =
  (file: string, pattern: RegExp) =>
  (c: Context): boolean | null => {
    const s = c.read(file);
    return s === undefined ? null : pattern.test(s);
  };
const locatedTextCheck =
  (file: string, pattern: RegExp): Check["run"] =>
  (c) => {
    const text = c.read(file);
    if (text === undefined) return null;
    const match = pattern.exec(text);
    if (!match) return false;
    return {
      path: file,
      line: text.slice(0, match.index).split(/\r\n|\r|\n/).length,
    };
  };
const missingFile = (c: Context, path: string): boolean | null => {
  const state = c.status(path, "file");
  return state === "unavailable" ? null : state === "missing";
};
const anyFile = (c: Context, paths: string[]): boolean | null => {
  const states = paths.map((path) => c.status(path, "file"));
  if (states.includes("present")) return true;
  return states.includes("unavailable") ? null : false;
};
const noneOfFiles = (c: Context, paths: string[]): boolean | null => {
  const found = anyFile(c, paths);
  return found === null ? null : !found;
};
const field = (c: Context, key: string) => c.pkg?.[key];
const dependencies = (c: Context): Record<string, unknown> => ({
  ...(c.pkg?.dependencies && typeof c.pkg.dependencies === "object"
    ? c.pkg.dependencies
    : {}),
  ...(c.pkg?.devDependencies && typeof c.pkg.devDependencies === "object"
    ? c.pkg.devDependencies
    : {}),
});
const workflows = (c: Context): unknown[] | undefined => {
  const names = c.list(".github/workflows")?.filter((n) => /\.ya?ml$/i.test(n));
  if (!names?.length) return;
  if (names.length > 32) {
    c.noteSkip("limit_exceeded");
    return;
  }
  const results: unknown[] = [];
  for (const name of names) {
    const text = c.read(`.github/workflows/${name}`);
    if (text === undefined) return;
    if (Buffer.byteLength(text, "utf8") > 262144) {
      c.noteSkip("limit_exceeded");
      return;
    }
    try {
      const doc = parseDocument(text, { uniqueKeys: true });
      if (doc.errors.length) {
        c.noteSkip("invalid_input");
        return;
      }
      if (doc.warnings.length) {
        c.noteSkip("unsupported_input");
        return;
      }
      const parsed = doc.toJS({ maxAliasCount: 0 });
      const workflow = object(parsed),
        jobs = object(workflow?.jobs);
      if (
        !workflow ||
        !jobs ||
        Object.values(jobs).some((raw) => {
          const job = object(raw);
          if (!job) return true;
          if (job.steps === undefined) return typeof job.uses !== "string";
          return (
            !Array.isArray(job.steps) || job.steps.some((step) => !object(step))
          );
        })
      ) {
        c.noteSkip("invalid_input");
        return;
      }
      results.push(parsed);
    } catch {
      c.noteSkip("unsupported_input");
      return;
    }
  }
  return results;
};
const object = (v: unknown): Record<string, unknown> | undefined =>
  v !== null && typeof v === "object" && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : undefined;
const definitions: Check[] = [
  check(
    "DOC-001",
    "README is missing",
    "recommendation",
    "Add a README describing setup.",
    (c) =>
      noneOfFiles(c, [
        "README.md",
        "README.MD",
        "README",
        "README.txt",
        "README.rst",
        "README.markdown",
        "readme.md",
        "readme",
        "readme.txt",
        "readme.rst",
        "readme.markdown",
      ]),
  ),
  check(
    "GIT-001",
    ".gitignore is missing",
    "warning",
    "Add a .gitignore.",
    (c) => missingFile(c, ".gitignore"),
  ),
  check(
    "GIT-002",
    "node_modules is not ignored",
    "warning",
    "Add node_modules/ to .gitignore.",
    (c) => {
      if (c.status("package.json", "file") !== "present") return null;
      const s = c.read(".gitignore");
      return s === undefined ? null : !ignore().add(s).ignores("node_modules/");
    },
  ),
  check(
    "GIT-003",
    ".env is not ignored",
    "warning",
    "Ignore .env files.",
    (c) => {
      if (c.status(".env", "file") !== "present") return null;
      const s = c.read(".gitignore");
      return s === undefined ? null : !ignore().add(s).ignores(".env");
    },
  ),
  check(
    "NODE-001",
    "package.json is invalid JSON or not an object",
    "error",
    "Correct package.json.",
    (c) => {
      const text = c.read("package.json");
      if (text === undefined) return null;
      if (c.pkg) return false;
      const source = text.replace(/^\uFEFF/, "");
      const errors: ParseError[] = [];
      const node = parseTree(source, errors, {
        disallowComments: true,
        allowTrailingComma: false,
      });
      if (!errors.length && node?.type === "object") return true;
      const offset = errors[0]?.offset ?? node?.offset ?? 0;
      return {
        path: "package.json",
        line: source.slice(0, offset).split(/\r\n|\r|\n/).length,
      };
    },
  ),
  check(
    "NODE-002",
    "package.json has no test script",
    "recommendation",
    "Add a test script.",
    (c) => (c.pkg ? !scripts(c).test : null),
  ),
  check(
    "NODE-003",
    "package.json has no build script",
    "recommendation",
    "Add a build script if needed.",
    (c) => (c.pkg ? !scripts(c).build : null),
  ),
  check(
    "NODE-004",
    "No lockfile found",
    "recommendation",
    "Commit your package manager lockfile.",
    (c) =>
      c.pkg
        ? noneOfFiles(c, [
            "package-lock.json",
            "npm-shrinkwrap.json",
            "yarn.lock",
            "pnpm-lock.yaml",
          ])
        : null,
  ),
  check(
    "NODE-005",
    "Package scripts is not an object",
    "error",
    "Use an object mapping script names to commands.",
    (c) =>
      c.pkg && field(c, "scripts") !== undefined
        ? typeof field(c, "scripts") !== "object" ||
          field(c, "scripts") === null ||
          Array.isArray(field(c, "scripts"))
        : null,
  ),
  check(
    "NODE-006",
    "Package dependencies is not an object",
    "error",
    "Use an object mapping package names to versions.",
    (c) =>
      c.pkg && field(c, "dependencies") !== undefined
        ? typeof field(c, "dependencies") !== "object" ||
          field(c, "dependencies") === null ||
          Array.isArray(field(c, "dependencies"))
        : null,
  ),
  check(
    "NODE-007",
    "Package devDependencies is not an object",
    "error",
    "Use an object mapping package names to versions.",
    (c) =>
      c.pkg && field(c, "devDependencies") !== undefined
        ? typeof field(c, "devDependencies") !== "object" ||
          field(c, "devDependencies") === null ||
          Array.isArray(field(c, "devDependencies"))
        : null,
  ),
  check(
    "NODE-008",
    "Package private field is not boolean",
    "warning",
    "Set private to true or false.",
    (c) =>
      c.pkg && field(c, "private") !== undefined
        ? typeof field(c, "private") !== "boolean"
        : null,
  ),
  check(
    "NODE-009",
    "Package type is invalid",
    "error",
    "Set type to module or commonjs.",
    (c) =>
      c.pkg && field(c, "type") !== undefined
        ? !["module", "commonjs"].includes(String(field(c, "type")))
        : null,
  ),
  check(
    "NODE-010",
    "Package version is not a string",
    "error",
    "Use a semantic version string.",
    (c) =>
      c.pkg && field(c, "version") !== undefined
        ? typeof field(c, "version") !== "string"
        : null,
  ),
  check(
    "NODE-011",
    "Package name is not a string",
    "error",
    "Use a valid npm package name.",
    (c) =>
      c.pkg && field(c, "name") !== undefined
        ? typeof field(c, "name") !== "string"
        : null,
  ),
  check(
    "DOCKER-001",
    "Dockerfile has no .dockerignore",
    "warning",
    "Add .dockerignore to exclude local files from the build context.",
    (c) =>
      c.status("Dockerfile", "file") === "present"
        ? missingFile(c, ".dockerignore")
        : null,
  ),
  check(
    "DOCKER-002",
    "Final Docker stage has no USER instruction",
    "recommendation",
    "Consider specifying a non-root USER in the final stage.",
    (c) => {
      const text = c.read("Dockerfile");
      if (text === undefined) return null;
      const stage = finalStageUser(text);
      if (stage === undefined) {
        c.noteSkip("unsupported_input");
        return null;
      }
      return stage.user === undefined;
    },
  ),
  check(
    "DOCKER-003",
    "Dockerfile uses latest image tag",
    "recommendation",
    "Pin base images to a reviewed version or digest.",
    textCheck("Dockerfile", /^[ \t]*FROM[ \t]+\S+:latest(?:[ \t\r\n]|$)/im),
  ),
  check(
    "DOCKER-004",
    "Final Docker stage explicitly uses root user",
    "warning",
    "Use a non-root runtime user where possible.",
    (c) => {
      const text = c.read("Dockerfile");
      if (text === undefined) return null;
      const stage = finalStageUser(text);
      if (stage === undefined) {
        c.noteSkip("unsupported_input");
        return null;
      }
      return /^(?:root|0)(?::.*)?$/.test(stage.user ?? "") && stage.line
        ? { path: "Dockerfile", line: stage.line }
        : false;
    },
  ),
  check(
    "DOCKER-005",
    "Dockerfile copies local environment files",
    "warning",
    "Avoid copying secret-bearing environment files into images.",
    textCheck("Dockerfile", /^[ \t]*(?:COPY|ADD)[ \t]+\.env(?:[ \t\r\n]|$)/im),
  ),
  check(
    "ENV-001",
    "Environment file exists without an example",
    "recommendation",
    "Provide a secret-free .env.example.",
    (c) =>
      c.status(".env", "file") === "present"
        ? missingFile(c, ".env.example")
        : null,
  ),
  check(
    "ENV-002",
    "Environment example defines variables absent from the local environment file",
    "recommendation",
    "Compare .env.example with .env; add needed values locally or document optional variables.",
    (c) => {
      const example = c.read(".env.example"),
        local = c.read(".env");
      if (example === undefined || local === undefined) return null;
      const key = (line: string) =>
        /^[ \t]*(?:export[ \t]+)?([A-Za-z_][A-Za-z0-9_]*)[ \t]*=/.exec(
          line,
        )?.[1];
      const provided = new Set(
        local
          .split(/\r\n|\r|\n/)
          .map(key)
          .filter((value): value is string => value !== undefined),
      );
      const index = example.split(/\r\n|\r|\n/).findIndex((line) => {
        const name = key(line);
        return name !== undefined && !provided.has(name);
      });
      return index < 0 ? false : { path: ".env.example", line: index + 1 };
    },
  ),
  check(
    "SEC-001",
    "Example environment contains a private key",
    "warning",
    "Remove private key material and rotate any exposed key.",
    locatedTextCheck(
      ".env.example",
      /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,
    ),
  ),
  check(
    "SEC-002",
    "Example environment contains an AWS access key",
    "warning",
    "Remove the credential and rotate it if real.",
    locatedTextCheck(".env.example", /\bAKIA[0-9A-Z]{16}\b/),
  ),
  check(
    "SEC-003",
    "Example environment contains a GitHub token",
    "warning",
    "Remove the credential and revoke it if real.",
    locatedTextCheck(".env.example", /\bghp_[A-Za-z0-9]{36}\b/),
  ),
  check(
    "TS-001",
    "TypeScript dependency has no tsconfig.json",
    "recommendation",
    "Add a TypeScript configuration when compiling TypeScript.",
    (c) =>
      c.pkg && dependencies(c).typescript
        ? missingFile(c, "tsconfig.json")
        : null,
  ),
  check(
    "TS-002",
    "tsconfig.json contains invalid JSON with comments or is not an object",
    "error",
    "Correct the TypeScript configuration syntax and use a JSON object.",
    (c) => {
      const text = c.read("tsconfig.json");
      if (text === undefined) return null;
      const source = text.replace(/^\uFEFF/, "");
      const errors: ParseError[] = [];
      const node = parseTree(source, errors, { allowTrailingComma: true });
      if (errors.length || !node || node.type !== "object") {
        const offset = errors[0]?.offset ?? node?.offset ?? 0;
        return {
          path: "tsconfig.json",
          line: source.slice(0, offset).split(/\r\n|\r|\n/).length,
        };
      }
      return false;
    },
  ),
  check(
    "PY-001",
    "Python project has no dependency specification",
    "recommendation",
    "Document dependencies in pyproject.toml or requirements.txt.",
    (c) =>
      anyFile(c, ["app.py", "main.py"]) === true
        ? noneOfFiles(c, ["pyproject.toml", "requirements.txt", "Pipfile"])
        : null,
  ),
  check(
    "WEB-001",
    "Vite project has no build script",
    "warning",
    "Add a Vite build script.",
    (c) => (c.pkg && dependencies(c).vite ? !scripts(c).build : null),
  ),
  check(
    "WEB-002",
    "Next.js project has no build script",
    "warning",
    "Add a Next.js build script.",
    (c) =>
      c.pkg && (c.framework === "nextjs" || dependencies(c).next)
        ? !scripts(c).build
        : null,
  ),
  check(
    "DOC-002",
    "Public npm package has no license field",
    "recommendation",
    "Specify an SPDX license identifier.",
    (c) =>
      c.pkg && field(c, "private") !== true ? !field(c, "license") : null,
  ),
  check(
    "DOC-003",
    "Public npm package has no description",
    "recommendation",
    "Describe the package in package.json.",
    (c) =>
      c.pkg && field(c, "private") !== true ? !field(c, "description") : null,
  ),
  check(
    "GIT-004",
    "Local private key file exists in project root",
    "warning",
    "Move private keys outside the project and verify they are not tracked.",
    (c) => anyFile(c, ["id_rsa", "id_ed25519"]),
  ),
  check(
    "GHA-001",
    "GitHub Actions workflow grants write-all permissions",
    "warning",
    "Use explicit, least-privilege token permissions for each job.",
    (c) => {
      const files = workflows(c);
      if (!files) return null;
      return files.some((f) => {
        const workflow = object(f);
        const jobs = object(workflow?.jobs);
        return (
          workflow?.permissions === "write-all" ||
          Object.values(jobs ?? {}).some(
            (j) => object(j)?.permissions === "write-all",
          )
        );
      });
    },
  ),
  check(
    "GHA-002",
    "GitHub Actions workflow uses a moving branch reference",
    "recommendation",
    "Pin third-party actions to a verified commit SHA or reviewed release tag.",
    (c) => {
      const files = workflows(c);
      if (!files) return null;
      return files.some((f) =>
        Object.values(object(object(f)?.jobs) ?? {}).some((j) => {
          const steps = object(j)?.steps;
          return (
            Array.isArray(steps) &&
            steps.some((step) => {
              const uses = object(step)?.uses;
              return (
                typeof uses === "string" &&
                /@(main|master|develop|dev|HEAD)$/i.test(uses)
              );
            })
          );
        }),
      );
    },
  ),
  check(
    "GHA-003",
    "A pull_request_target workflow checks out PR head code before running a command",
    "warning",
    "Avoid executing untrusted PR code in pull_request_target; use a pull_request workflow with minimal permissions when possible.",
    (c) => {
      const files = workflows(c);
      if (!files) return null;
      return files.some((file) => {
        const workflow = object(file),
          trigger = workflow?.on;
        const target =
          trigger === "pull_request_target" ||
          (Array.isArray(trigger) && trigger.includes("pull_request_target")) ||
          Object.hasOwn(object(trigger) ?? {}, "pull_request_target");
        if (!target) return false;
        return Object.values(object(workflow?.jobs) ?? {}).some((job) => {
          const steps = object(job)?.steps;
          if (!Array.isArray(steps)) return false;
          return steps.some((step, index) => {
            const item = object(step),
              uses = item?.uses,
              ref = object(item?.with)?.ref;
            const head =
              typeof ref === "string" &&
              /\$\{\{\s*github\.event\.pull_request\.head\.(?:sha|ref)\s*\}\}/i.test(
                ref,
              );
            return (
              typeof uses === "string" &&
              /^actions\/checkout@/i.test(uses) &&
              head &&
              steps.slice(index + 1).some((later) => {
                const command = object(later)?.run;
                return typeof command === "string" && command.trim().length > 0;
              })
            );
          });
        });
      });
    },
  ),
  ...reactChecks,
  ...tailwindChecks,
  ...tomlChecks,
  ...composeChecks,
  ...deploymentConfigChecks,
  ...environmentSecurityChecks,
  ...gitEnvironmentChecks,
];

export const checks: Check[] = definitions.map((check) => {
  const rationale = rationales[check.id];
  if (!rationale)
    throw new Error(`Missing rationale for built-in check ${check.id}`);
  return { ...check, rationale };
});
