import { lstatSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
export interface FixResult {
  status: "planned" | "created" | "skipped" | "error";
  message: string;
}
// Only create a new, fixed-name file. Never follow or modify an existing entry.
export function fix(root: string, dryRun: boolean): FixResult {
  const base = resolve(root),
    target = join(base, ".gitignore");
  try {
    const s = lstatSync(base);
    if (!s.isDirectory() || s.isSymbolicLink())
      return {
        status: "error",
        message: "Project directory must be a real directory.",
      };
  } catch {
    return { status: "error", message: "Project directory is unavailable." };
  }
  try {
    lstatSync(target);
    return {
      status: "skipped",
      message: ".gitignore already exists; no changes made.",
    };
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "ENOENT")
      return { status: "error", message: "Could not inspect .gitignore." };
  }
  if (dryRun)
    return {
      status: "planned",
      message: "Would create .gitignore with node_modules/ and .env entries.",
    };
  try {
    writeFileSync(target, "node_modules/\n.env\n.env.local\n", {
      flag: "wx",
      mode: 0o644,
    });
    return {
      status: "created",
      message: "Created .gitignore with node_modules/ and .env entries.",
    };
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "EEXIST")
      return {
        status: "skipped",
        message: ".gitignore already exists; no changes made.",
      };
    return { status: "error", message: "Could not create .gitignore." };
  }
}
