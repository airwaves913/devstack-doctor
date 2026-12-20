// A 404 is necessary, but npm may still reserve or reject a name. Never publish from this script.
const name = "devstack-doctor";
try {
  const response = await fetch(`https://registry.npmjs.org/${name}`, {
    signal: AbortSignal.timeout(15000),
  });
  if (response.status !== 404) {
    console.error(
      `Package availability preflight failed (HTTP ${response.status}). Verify ownership and release policy before publishing.`,
    );
    process.exitCode = 1;
  } else
    console.log(
      "Registry returned 404; npm will make the final availability decision.",
    );
} catch {
  console.error("Package availability preflight failed: registry unavailable.");
  process.exitCode = 1;
}
