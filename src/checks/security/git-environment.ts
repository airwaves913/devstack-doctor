import ignore from "ignore";
import type { Check } from "../../core/types.js";

const localEnvironmentFiles = [
  ".env.local",
  ".env.development.local",
  ".env.test.local",
  ".env.production.local",
];
export const gitEnvironmentChecks: Check[] = [
  {
    id: "GIT-005",
    description:
      "A local environment file is not ignored by the root .gitignore",
    severity: "warning",
    remedy:
      "Review root ignore rules for local environment files and verify whether any are already tracked.",
    run: (c) => {
      const states = localEnvironmentFiles.map((path) =>
        c.status(path, "file"),
      );
      if (!states.includes("present")) return null;
      const rules = c.read(".gitignore");
      if (rules === undefined) return null;
      const matcher = ignore().add(rules);
      if (
        localEnvironmentFiles.some(
          (path, index) =>
            states[index] === "present" && !matcher.ignores(path),
        )
      )
        return true;
      return states.includes("unavailable") ? null : false;
    },
  },
];
