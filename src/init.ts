import { lstatSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
/** Create an explicit configuration without replacing any existing path. */
export function init(root: string): { ok: boolean; message: string } {
  const base = resolve(root),
    file = join(base, ".devstack-doctor.json");
  try {
    const st = lstatSync(base);
    if (!st.isDirectory() || st.isSymbolicLink())
      return {
        ok: false,
        message: "Project directory must be a real directory.",
      };
    try {
      lstatSync(file);
      return {
        ok: false,
        message: "Configuration already exists; no changes made.",
      };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT")
        return { ok: false, message: "Could not inspect configuration." };
    }
    writeFileSync(file, '{\n  "version": 1,\n  "exclude": []\n}\n', {
      flag: "wx",
      mode: 0o644,
    });
    return { ok: true, message: "Created .devstack-doctor.json." };
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "EEXIST")
      return {
        ok: false,
        message: "Configuration already exists; no changes made.",
      };
    return { ok: false, message: "Could not create configuration." };
  }
}
