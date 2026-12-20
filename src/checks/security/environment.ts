import type { Check } from "../../core/types.js";
export const environmentSecurityChecks: Check[] = [
  {
    id: "SUPABASE-001",
    description:
      "A public environment variable is named for a Supabase service role key",
    severity: "warning",
    remedy:
      "Keep service role keys server-side; expose only appropriately scoped public credentials.",
    run: (c) => {
      const text = c.read(".env.example");
      if (text === undefined) return null;
      const lines = text.split(/\r\n|\r|\n/);
      const index = lines.findIndex((line) =>
        /^[ \t]*(?:export[ \t]+)?(?:NEXT_PUBLIC_|VITE_|PUBLIC_)SUPABASE_SERVICE_ROLE_KEY[ \t]*=/.test(
          line,
        ),
      );
      return index < 0 ? false : { path: ".env.example", line: index + 1 };
    },
  },
];
