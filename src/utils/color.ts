import type { Severity } from "../core/types.js";
/** Disable terminal color when redirected, in CI, or when users opt out. */
export function shouldColor(
  isTTY: boolean | undefined,
  env: NodeJS.ProcessEnv,
): boolean {
  return (
    isTTY === true &&
    env.NO_COLOR === undefined &&
    env.CI === undefined &&
    env.TERM !== "dumb"
  );
}
export function severityLabel(severity: Severity, enabled: boolean): string {
  const label = severity.toUpperCase();
  if (!enabled) return label;
  const color = { error: 31, warning: 33, recommendation: 36 }[severity];
  return `\u001b[${color}m${label}\u001b[0m`;
}
