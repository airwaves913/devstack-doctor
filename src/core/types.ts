export type PathStatus = "present" | "missing" | "unavailable";
export type Severity = "error" | "warning" | "recommendation";
/** Read-only access to bounded project files. File contents must never be included in findings. */
export interface Context {
  /** Missing is distinct from a symlink, invalid path, wrong file type, or inaccessible path. */
  status(path: string, kind?: "file" | "directory"): PathStatus;
  has(path: string): boolean;
  read(path: string): string | undefined;
  list(path: string): string[] | undefined;
  pkg: Record<string, unknown> | undefined;
  framework?: "nextjs";
}
/** Return true for a finding, false for a pass, or null when the check is not applicable. */
export interface Check {
  id: string;
  description: string;
  severity: Severity;
  remedy: string;
  run(context: Context): boolean | null;
}
export type Finding = Omit<Check, "run">;
