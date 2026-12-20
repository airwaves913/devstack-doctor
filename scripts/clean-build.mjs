import { rmSync } from "node:fs";
import { fileURLToPath } from "node:url";

// dist contains generated output only; unlink a symlink rather than following it.
rmSync(fileURLToPath(new URL("../dist", import.meta.url)), {
  recursive: true,
  force: true,
});
