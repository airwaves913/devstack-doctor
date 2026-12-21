import { Buffer } from "node:buffer";

export type ProjectSnapshot = Readonly<Record<string, SnapshotEntry>>;

export type SnapshotEntry =
  | { kind: "file"; text: string }
  | { kind: "directory" | "unavailable" | "oversized" };

export const MAX_SNAPSHOT_BYTES = 16 * 1024 * 1024;
const MAX_ENTRIES = 4096;
const MAX_FILE_BYTES = 1024 * 1024;

export function validSnapshotPath(path: string): boolean {
  return (
    path.length <= 1024 &&
    !/[\\:\p{Cc}]/u.test(path) &&
    path.split("/").every((part) => part && part !== "." && part !== "..") &&
    !/[\uD800-\uDFFF]/u.test(path)
  );
}

export function prepareSnapshot(input: unknown): Map<string, SnapshotEntry> {
  const invalid = () => new Error("Invalid project snapshot.");
  if (!input || typeof input !== "object" || Array.isArray(input))
    throw invalid();
  const entries = Object.entries(input);
  if (entries.length > MAX_ENTRIES) throw invalid();
  let bytes = 0;
  const snapshot = new Map<string, SnapshotEntry>();
  for (const [path, entry] of entries) {
    if (
      !validSnapshotPath(path) ||
      !entry ||
      typeof entry !== "object" ||
      Array.isArray(entry)
    )
      throw invalid();
    const keys = Object.keys(entry);
    if (
      entry.kind === "file" &&
      typeof entry.text === "string" &&
      keys.length === 2 &&
      keys.includes("text") &&
      keys.includes("kind")
    ) {
      const size = Buffer.byteLength(entry.text);
      bytes += size;
      if (bytes > MAX_SNAPSHOT_BYTES) throw invalid();
      snapshot.set(
        path,
        size > MAX_FILE_BYTES
          ? { kind: "oversized" }
          : { kind: "file", text: entry.text },
      );
    } else if (
      keys.length === 1 &&
      keys[0] === "kind" &&
      (entry.kind === "directory" ||
        entry.kind === "unavailable" ||
        entry.kind === "oversized")
    ) {
      snapshot.set(path, { kind: entry.kind });
    } else throw invalid();
  }
  for (const path of snapshot.keys()) {
    const parts = path.split("/");
    for (let i = 1; i < parts.length; i++) {
      if (snapshot.get(parts.slice(0, i).join("/"))?.kind !== "directory")
        throw invalid();
    }
  }
  return snapshot;
}
