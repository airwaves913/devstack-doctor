export type Severity = "error" | "warning" | "recommendation";
/** Read-only access to bounded project files. File contents must never be included in findings. */
export interface Context {
  has(path: string): boolean;
  read(path: string): string | undefined;
  list(path: string): string[] | undefined;
  pkg: Record<string, unknown> | undefined;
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
