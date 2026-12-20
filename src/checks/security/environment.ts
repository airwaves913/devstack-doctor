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
      return text
        .split(/\r?\n/)
        .some((line) =>
          /^\s*(?:export\s+)?(?:NEXT_PUBLIC_|VITE_|PUBLIC_)SUPABASE_SERVICE_ROLE_KEY\s*=/.test(
            line,
          ),
        );
    },
  },
];
