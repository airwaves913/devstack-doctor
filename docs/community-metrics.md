# Community metrics

Run `node scripts/community-metrics.mjs [OWNER/REPO]` to query GitHub's REST API. This is optional and is never called by the scanner. `GITHUB_TOKEN` may be supplied in the environment to increase rate limits; do not include it in reports. API errors, timeouts, and pagination overflow cause a nonzero exit rather than silently returning partial results.

Stars and forks come from repository metadata. Open and closed issue counts exclude pull requests. Merged pull requests are counted by `merged_at`. Distinct external contributors are unique, case-insensitive PR author logins for merged pull requests, excluding the repository owner, accounts marked Bot, and logins ending `[bot]`. The 12-month measure uses the merge date and a UTC one-year cutoff. Releases exclude drafts and include prereleases. The timestamp shows when the computation ran.

These are observable proxies, not proof of independent people or meaningful contributions. Deleted or missing authors are excluded; bot detection is incomplete, accounts can change identity, renamed accounts can distort historical deduplication, and an organization owner is not a comprehensive maintainer list. API permissions, rate limits, eventual consistency, and repository history affect results. No target contributor count is guaranteed.
