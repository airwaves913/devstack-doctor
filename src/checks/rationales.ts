/** Human-readable rationale for each built-in diagnostic, independent of project input. */
export const rationales: Readonly<Record<string, string>> = {
  "TAILWIND-001":
    "Tailwind CSS 4 moved its PostCSS plugin to a separate package, so loading the old plugin can break a build using this configuration.",
  "GHA-003":
    "The pull_request_target event can have access to privileged context; running untrusted PR code in that context can expose credentials or repository permissions.",
  "GIT-005":
    "Local environment variants can contain secrets even when the base .env file is already ignored; ignore rules do not untrack files already committed.",
  "REACT-001":
    "React DOM generally expects a compatible React major version; mismatched direct dependencies can cause installation or runtime problems.",
  "DOC-001":
    "A README gives contributors a discoverable starting point for setup and usage.",
  "GIT-001":
    "Without ignore rules, generated files and local configuration can be added to version control accidentally.",
  "GIT-002":
    "Dependency directories are generated locally and generally should not be committed.",
  "GIT-003":
    "A local environment file can contain credentials and should not be added to version control accidentally.",
  "GIT-004":
    "A private key stored in the project root can be accidentally committed or included in build artifacts.",
  "NODE-001":
    "Node and npm require package.json to contain a JSON object; invalid syntax prevents normal project tooling from reading it.",
  "NODE-002":
    "A test script gives contributors and CI a consistent way to run project tests.",
  "NODE-003":
    "Projects that need a build benefit from a documented command; some projects do not require one.",
  "NODE-004":
    "A lockfile helps reproduce dependency resolution across development and CI environments.",
  "NODE-005":
    "The scripts field must map script names to commands for npm to interpret it correctly.",
  "NODE-006":
    "The dependencies field must map package names to version specifications.",
  "NODE-007":
    "The devDependencies field must map package names to version specifications.",
  "NODE-008":
    "A non-boolean private field can make the intended publication policy ambiguous.",
  "NODE-009": "Node recognizes module and commonjs as package type values.",
  "NODE-010":
    "The package version is expected to be a string; this check does not validate semantic version syntax.",
  "NODE-011":
    "The package name is expected to be a string; this check does not validate all npm naming rules.",
  "DOCKER-001":
    "An unfiltered Docker build context can include local credentials, dependencies, and other unnecessary files.",
  "DOCKER-002":
    "An explicit runtime user makes the final image's intended privileges clearer; the base image may already specify a user.",
  "DOCKER-003":
    "A moving latest tag can change the base image between builds without a source change.",
  "DOCKER-004":
    "A container running as root has broader privileges inside the container than a non-root process.",
  "DOCKER-005":
    "Copying a local environment file can embed credentials into an image layer.",
  "DOCKER-006":
    "Privileged containers receive broad host capabilities and can weaken isolation.",
  "ENV-001":
    "A secret-free example can document configuration expected by other developers without sharing local values.",
  "ENV-002":
    "An example key missing from the local file may need a value; it may also be optional or injected externally.",
  "SEC-001":
    "Private key material in an example file can be committed or shared unintentionally.",
  "SEC-002":
    "A string resembling an AWS access key in an example file may expose a credential if it is real.",
  "SEC-003":
    "A string resembling a GitHub token in an example file may expose a credential if it is real.",
  "TS-001":
    "A TypeScript configuration records project compiler settings; some projects use an alternative configuration path.",
  "TS-002":
    "An invalid TypeScript configuration cannot be parsed reliably by project tooling.",
  "PY-001":
    "A dependency specification helps other developers reproduce a Python environment.",
  "PY-002":
    "Invalid pyproject.toml syntax can prevent Python packaging and tooling from loading project settings.",
  "WEB-001":
    "A Vite application generally needs a build command to produce a deployable bundle.",
  "WEB-002":
    "A Next.js application generally needs a build command for production deployment.",
  "DOC-002":
    "A license identifier communicates reuse terms to users of a public package.",
  "DOC-003":
    "A package description helps users and contributors understand its purpose.",
  "GHA-001":
    "A write-all workflow token grants broader repository permissions than most jobs require.",
  "GHA-002":
    "A moving branch reference can change the action code executed by a workflow without a workflow edit.",
  "SUPABASE-001":
    "Public frontend environment variables are exposed to clients, while a service role key is intended for privileged server-side use.",
  "SUPABASE-002":
    "Invalid TOML can prevent Supabase tooling from loading the local configuration.",
  "CF-001":
    "Invalid Wrangler JSON configuration can prevent deployment tooling from reading project settings.",
  "CF-002":
    "Invalid Wrangler TOML configuration can prevent deployment tooling from reading project settings.",
  "COMPOSE-001":
    "Invalid Compose YAML can prevent containers from being configured or started.",
  "POSTGRES-001":
    "Trust authentication can permit database connections without password verification.",
  "VERCEL-001":
    "Invalid Vercel JSON can prevent deployment tooling from reading project settings.",
};
