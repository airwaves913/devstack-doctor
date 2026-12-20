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
    [
      { login: "Alice", type: "User" },
      { login: "ALICE", type: "User" },
      { login: "Carol", type: "User" },
      { login: "OWNER", type: "User" },
      { login: "ci[bot]", type: "Bot" },
      { login: "other[bot]", type: "User" },
    ],
    new Date("2026-12-20T00:00:00Z"),
  );
  assert.equal(r.openIssues, 1);
  assert.equal(r.closedIssues, 1);
  assert.equal(r.mergedPullRequests, 5);
  assert.equal(r.externalContributors, 2);
  assert.equal(r.externalMergedContributors, 2);
  assert.equal(r.externalMergedContributorsLast12Months, 1);
  assert.equal(r.releases, 1);
});
test("invalid repository is rejected before network access", async () => {
  await assert.rejects(collectMetrics("../bad"), /OWNER\/REPO/);
});

test("metrics collector paginates issues and reports API failures without returning partial results", async () => {
  const original = globalThis.fetch;
  const requests = [];
  try {
    globalThis.fetch = async (url, options) => {
      requests.push({
        url: String(url),
        authorization: options.headers.Authorization,
      });
      const u = new URL(url);
      let data;
      if (u.pathname === "/repos/owner/repo")
        data = {
          owner: { login: "owner" },
          stargazers_count: 10,
          forks_count: 4,
        };
      else if (u.pathname.endsWith("/issues"))
        data =
          u.searchParams.get("page") === "1"
            ? Array.from({ length: 100 }, () => ({ state: "open" }))
            : [{ state: "closed" }, { state: "open", pull_request: {} }];
      else if (u.pathname.endsWith("/pulls"))
        data = [
          { merged_at: "2026-01-01", user: { login: "alice", type: "User" } },
        ];
      else if (u.pathname.endsWith("/releases")) data = [{ draft: false }];
      else if (u.pathname.endsWith("/contributors"))
        data =
          u.searchParams.get("page") === "1"
            ? Array.from({ length: 100 }, () => ({
                login: "alice",
                type: "User",
              }))
            : [
                { login: "bob", type: "User" },
                { login: "owner", type: "User" },
              ];
      else throw Error("unexpected path");
      return { ok: true, status: 200, json: async () => data };
    };
    const r = await collectMetrics("owner/repo", "synthetic-token");
    assert.equal(r.openIssues, 100);
    assert.equal(r.closedIssues, 1);
    assert.equal(r.externalMergedContributors, 1);
    assert.equal(r.externalContributors, 2);
    assert.equal(r.releases, 1);
    assert(requests.some((r) => r.url.includes("page=2")));
    assert(
      requests.some(
        (r) => r.url.includes("/contributors?") && r.url.includes("page=2"),
      ),
    );
    assert(requests.every((r) => r.authorization === "Bearer synthetic-token"));
    globalThis.fetch = async () => ({
      ok: false,
      status: 403,
      json: async () => ({}),
    });
    await assert.rejects(
      collectMetrics("owner/repo", "synthetic-token"),
      (e) =>
        /HTTP 403/.test(e.message) && !e.message.includes("synthetic-token"),
    );
  } finally {
    globalThis.fetch = original;
  }
});
