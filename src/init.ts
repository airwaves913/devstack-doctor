import { createExclusive } from "./utils/create-exclusive.js";
export function init(root: string): { ok: boolean; message: string } {
  const result = createExclusive(
    root,
    ".devstack-doctor.json",
    '{\n  "version": 1,\n  "exclude": []\n}\n',
  );
  const cleanup = result.cleanupFailed
    ? " Temporary-file cleanup failed; inspect your system temporary directory."
    : "";
  if (result.status === "created")
    return { ok: true, message: "Created .devstack-doctor.json." + cleanup };
  if (result.status === "exists")
    return {
      ok: false,
      message: "Configuration already exists; no changes made." + cleanup,
    };
  if (result.status === "unsupported")
    return {
      ok: false,
      message:
        "Could not safely create configuration: the trusted temporary directory and project must be on the same filesystem, with hard links permitted." +
        cleanup,
    };
  return {
    ok: false,
    message: "Could not safely create configuration." + cleanup,
  };
}
