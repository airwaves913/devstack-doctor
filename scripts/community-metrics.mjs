import { pathToFileURL } from "node:url";

export function calculateMetrics(
  repo,
  issues,
  pulls,
  releases,
  commitContributors,
  now = new Date(),
) {
  const cutoff = new Date(now);
  cutoff.setUTCFullYear(cutoff.getUTCFullYear() - 1);
  const external = (user) =>
    user &&
    user.type !== "Bot" &&
    typeof user.login === "string" &&
    !/\[bot\]$/i.test(user.login) &&
    user.login.toLowerCase() !== repo.owner.login.toLowerCase();
  const merged = pulls.filter((pr) => pr.merged_at);
  const contributors = new Set(
    merged
      .filter((pr) => external(pr.user))
      .map((pr) => pr.user.login.toLowerCase()),
  );
  const recent = new Set(
    merged
      .filter(
        (pr) =>
          external(pr.user) &&
          new Date(pr.merged_at) >= cutoff &&
          new Date(pr.merged_at) <= now,
      )
      .map((pr) => pr.user.login.toLowerCase()),
  );
  const realIssues = issues.filter((issue) => !issue.pull_request);
  return {
    stars: repo.stargazers_count,
    forks: repo.forks_count,
    openIssues: realIssues.filter((i) => i.state === "open").length,
    closedIssues: realIssues.filter((i) => i.state === "closed").length,
    mergedPullRequests: merged.length,
    externalContributors: new Set(
      commitContributors
        .filter(external)
        .map((user) => user.login.toLowerCase()),
    ).size,
    externalMergedContributors: contributors.size,
    externalMergedContributorsLast12Months: recent.size,
    releases: releases.filter((r) => !r.draft).length,
    evaluatedAt: now.toISOString(),
  };
}

export async function collectMetrics(
  repository,
  token = process.env.GITHUB_TOKEN,
) {
  if (
    !/^[A-Za-z0-9][A-Za-z0-9-]{0,38}\/[A-Za-z0-9_.-]+$/.test(repository) ||
    [".", ".."].includes(repository.split("/")[1])
  )
    throw new Error("Repository must be OWNER/REPO.");
  const headers = {
    Accept: "application/vnd.github+json",
    "User-Agent": "devstack-doctor-metrics",
    "X-GitHub-Api-Version": "2022-11-28",
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  async function get(path) {
    const response = await fetch(`https://api.github.com${path}`, {
      headers,
      signal: AbortSignal.timeout(30000),
    });
    if (!response.ok)
      throw new Error(
        `GitHub API returned HTTP ${response.status}; check access and rate limits.`,
      );
    return response.json();
  }
  async function all(path) {
    const items = [];
    for (let page = 1; page <= 1000; page++) {
      const batch = await get(
        `${path}${path.includes("?") ? "&" : "?"}per_page=100&page=${page}`,
      );
      if (!Array.isArray(batch))
        throw new Error("Unexpected GitHub API response.");
      items.push(...batch);
      if (batch.length < 100) return items;
    }
    throw new Error("Pagination limit exceeded; result would be incomplete.");
  }
  const prefix = `/repos/${repository}`;
  const repo = await get(prefix);
  const issues = await all(`${prefix}/issues?state=all`);
  const pulls = await all(`${prefix}/pulls?state=closed`);
  const releases = await all(`${prefix}/releases`);
  const contributors = await all(`${prefix}/contributors`);
  return calculateMetrics(repo, issues, pulls, releases, contributors);
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  try {
    console.log(
      JSON.stringify(
        await collectMetrics(process.argv[2] ?? "airwaves913/devstack-doctor"),
        null,
        2,
      ),
    );
  } catch (error) {
    console.error(
      error instanceof Error ? error.message : "Metrics collection failed.",
    );
    process.exitCode = 1;
  }
}
