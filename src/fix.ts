export interface FixResult {
  status: "planned" | "error";
  message: string;
}

export function fix(dryRun: boolean): FixResult {
  return dryRun
    ? {
        status: "planned",
        message:
          "Suggested .gitignore entries:\n  node_modules/\n  .env\n  .env.local\n  .env.*.local",
      }
    : {
        status: "error",
        message:
          "Live project writes are disabled. Use fix --dry-run to display the suggested .gitignore entries.",
      };
}
