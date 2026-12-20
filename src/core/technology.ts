import type { Context } from "./types.js";
/** Conservative signals: a technology is listed when its manifest or configuration is present. */
export function detectTechnologies(c: Context): string[] {
  const pkg = c.pkg;
  const dependencies = {
    ...(pkg?.dependencies && typeof pkg.dependencies === "object"
      ? pkg.dependencies
      : {}),
    ...(pkg?.devDependencies && typeof pkg.devDependencies === "object"
      ? pkg.devDependencies
      : {}),
  } as Record<string, unknown>;
  const found: string[] = [];
  const add = (name: string, condition: unknown) => {
    if (condition) found.push(name);
  };
  add("Node.js", c.has("package.json"));
  add(
    "JavaScript",
    [
      "jsconfig.json",
      "index.js",
      "index.mjs",
      "index.cjs",
      "src/index.js",
      "src/index.mjs",
      "src/index.cjs",
    ].some((path) => c.status(path, "file") === "present"),
  );
  add("TypeScript", dependencies.typescript || c.has("tsconfig.json"));
  add("React", dependencies.react);
  add("Next.js", dependencies.next);
  add("Vite", dependencies.vite);
  add("Tailwind CSS", dependencies.tailwindcss);
  add(
    "Supabase",
    dependencies["@supabase/supabase-js"] || c.has("supabase/config.toml"),
  );
  add("Vercel", c.has("vercel.json"));
  add(
    "Cloudflare",
    c.has("wrangler.toml") || c.has("wrangler.jsonc") || c.has("wrangler.json"),
  );
  add("Docker", c.has("Dockerfile"));
  add(
    "Docker Compose",
    c.has("compose.yaml") ||
      c.has("compose.yml") ||
      c.has("docker-compose.yml") ||
      c.has("docker-compose.yaml"),
  );
  add(
    "Python",
    c.has("pyproject.toml") ||
      c.has("requirements.txt") ||
      c.has("main.py") ||
      c.has("app.py"),
  );
  add("Git", c.has(".git"));
  add("GitHub Actions", c.has(".github/workflows"));
  return found;
}
