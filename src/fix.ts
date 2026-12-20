import { createExclusive } from "./utils/create-exclusive.js";
export interface FixResult {
  status: "planned" | "created" | "skipped" | "error";
  message: string;
}
export function fix(root: string, dryRun: boolean): FixResult {
  const result = createExclusive(
    root,
    ".gitignore",
    "node_modules/\n.env\n.env.local\n.env.*.local\n",
    dryRun,
  );
  const cleanup = result.cleanupFailed
    ? " Temporary-file cleanup failed; inspect your system temporary directory."
    : "";
  if (result.status === "planned")
    return {
      status: "planned",
      message:
        "Would create .gitignore with:\n  node_modules/\n  .env\n  .env.local\n  .env.*.local",
    };
  if (result.status === "created")
    return {
      status: "created",
      message:
        "Created .gitignore with node_modules/ and local environment-file entries." +
        cleanup,
    };
  if (result.status === "exists")
    return {
      status: "skipped",
      message: ".gitignore already exists; no changes made." + cleanup,
    };
  if (result.status === "unsupported")
    return {
      status: "error",
      message:
        "Could not safely create .gitignore: the trusted temporary directory and project must be on the same filesystem, with hard links permitted." +
        cleanup,
    };
  return {
    status: "error",
    message: "Could not safely create .gitignore." + cleanup,
  };
}
