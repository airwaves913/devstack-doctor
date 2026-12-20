/** Return final-stage USER instructions only when simple Dockerfile syntax is unambiguous. */
export function finalStageUser(
  text: string,
): { user?: string; line?: number } | undefined {
  // Heredoc bodies can contain instruction-like text; a nonstandard escape token
  // changes continuation semantics. Skip these instead of guessing.
  if (/<<|^[ \t]*#[ \t]*escape[ \t]*=[ \t]*`/im.test(text)) return;
  const logical: Array<{ text: string; line: number }> = [];
  let pending = "",
    pendingLine = 0;
  for (const [index, raw] of text.split(/\r\n|\r|\n/).entries()) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    if (/\\\\$/.test(line)) return;
    const continued = line.endsWith("\\");
    if (!pending) pendingLine = index + 1;
    pending +=
      (pending ? " " : "") + (continued ? line.slice(0, -1).trimEnd() : line);
    if (!continued) {
      logical.push({ text: pending, line: pendingLine });
      pending = "";
    }
  }
  if (pending) return;
  let stage = false;
  let user: string | undefined, userLine: number | undefined;
  for (const instruction of logical) {
    const line = instruction.text;
    if (/^FROM\s+\S/i.test(line)) {
      stage = true;
      user = undefined;
      userLine = undefined;
    } else if (/^USER(?:\s|$)/i.test(line)) {
      if (!stage) return;
      const value = line.replace(/^USER\s*/i, "").trim();
      if (!/^[A-Za-z0-9._-]+(?::[A-Za-z0-9._-]+)?$/.test(value)) return;
      user = value;
      userLine = instruction.line;
    }
  }
  return stage ? { user, line: userLine } : undefined;
}
