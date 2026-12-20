export type PathStatus = "present" | "missing" | "unavailable";
export type SkipReason =
  | "missing_input"
  | "unavailable_input"
  | "limit_exceeded"
  | "invalid_input"
  | "unsupported_input"
  | "not_applicable_or_unknown";
export type Severity = "error" | "warning" | "recommendation";
/** Read-only access to bounded project files. File contents must never be included in findings. */
export interface Context {
  /** Missing is distinct from a symlink, invalid path, wrong file type, or inaccessible path. */
  status(path: string, kind?: "file" | "directory"): PathStatus;
  has(path: string): boolean;
  read(path: string): string | undefined;
  list(path: string): string[] | undefined;
  /** Record a non-sensitive reason if a check subsequently returns null. */
  noteSkip(reason: SkipReason): void;
  pkg: Record<string, unknown> | undefined;
  framework?: "nextjs";
}
export interface FindingLocation {
  path: string;
  line: number;
}
/** Return a location or true for a finding, false for a pass, or null when not applicable. */
export interface Check {
  id: string;
  description: string;
  severity: Severity;
  remedy: string;
  rationale?: string;
  run(context: Context): boolean | null | FindingLocation;
}
export type Finding = Omit<Check, "run"> & { location?: FindingLocation };
