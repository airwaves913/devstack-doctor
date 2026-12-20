import { test } from "node:test";
import { strict as assert } from "node:assert";
import {
  calculateMetrics,
  collectMetrics,
} from "../scripts/community-metrics.mjs";
test("metrics count real issues and distinct external merged PR authors", () => {
  const repo = {
    owner: { login: "Owner" },
    stargazers_count: 3,
    forks_count: 2,
  };
  const issues = [
    { state: "open" },
    { state: "closed" },
    { state: "open", pull_request: {} },
  ];
  const pulls = [
    { merged_at: "2026-06-01", user: { login: "Alice", type: "User" } },
    { merged_at: "2026-07-01", user: { login: "ALICE", type: "User" } },
    { merged_at: "2024-01-01", user: { login: "Bob", type: "User" } },
    { merged_at: "2026-01-01", user: { login: "owner", type: "User" } },
    { merged_at: "2026-01-01", user: { login: "ci[bot]", type: "Bot" } },
    { merged_at: null, user: { login: "Carol", type: "User" } },
  ];
  const r = calculateMetrics(
    repo,
    issues,
    pulls,
    [{ draft: false }, { draft: true }],
    new Date("2026-12-20T00:00:00Z"),
  );
  assert.equal(r.openIssues, 1);
  assert.equal(r.closedIssues, 1);
  assert.equal(r.mergedPullRequests, 5);
  assert.equal(r.externalMergedContributors, 2);
  assert.equal(r.externalMergedContributorsLast12Months, 1);
  assert.equal(r.releases, 1);
});
test("invalid repository is rejected before network access", async () => {
  await assert.rejects(collectMetrics("../bad"), /OWNER\/REPO/);
});
