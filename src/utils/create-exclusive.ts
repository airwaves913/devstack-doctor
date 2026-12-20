import {
  linkSync,
  lstatSync,
  mkdtempSync,
  rmdirSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

type TargetName = ".gitignore" | ".devstack-doctor.json";
export type CreateStatus =
  "planned" | "created" | "exists" | "unsupported" | "error";
export interface CreateResult {
  status: CreateStatus;
  cleanupFailed?: boolean;
}

/** A hard link creates a new directory entry atomically and never opens an existing target. */
export function linkPreparedFile(
  source: string,
  target: string,
): Exclude<CreateStatus, "planned"> {
  try {
    linkSync(source, target);
    return "created";
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "EEXIST") return "exists";
    if (["EXDEV", "ENOTSUP", "EOPNOTSUPP", "EPERM"].includes(code ?? ""))
      return "unsupported";
    return "error";
  }
}

/** Create a fixed-name file without replacing an existing entry. */
export function createExclusive(
  root: string,
  name: TargetName,
  content: string,
  dryRun = false,
): CreateResult {
  if (name !== ".gitignore" && name !== ".devstack-doctor.json")
    return { status: "error" };
  const base = resolve(root),
    target = join(base, name);
  try {
    if (!lstatSync(base).isDirectory()) return { status: "error" };
  } catch {
    return { status: "error" };
  }
  try {
    lstatSync(target);
    return { status: "exists" };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT")
      return { status: "error" };
  }
  if (dryRun) return { status: "planned" };

  let directory: string | undefined,
    source: string | undefined,
    outcome: CreateResult = { status: "error" };
  try {
    // mkdtemp creates a private directory on POSIX; the OS temporary directory
    // must be trusted and reside on the same filesystem as the project.
    directory = mkdtempSync(join(tmpdir(), "devstack-doctor-"));
    source = join(directory, "content");
    writeFileSync(source, content, { flag: "wx", mode: 0o644 });
    outcome = { status: linkPreparedFile(source, target) };
  } catch {
    outcome = { status: "error" };
  } finally {
    let cleanupFailed = false;
    if (source)
      try {
        unlinkSync(source);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ENOENT")
          cleanupFailed = true;
      }
    if (directory)
      try {
        rmdirSync(directory);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ENOENT")
          cleanupFailed = true;
      }
    if (cleanupFailed) outcome.cleanupFailed = true;
  }
  return outcome;
}
