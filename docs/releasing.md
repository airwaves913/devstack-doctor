# Release procedure

See the dated [release-readiness snapshot](release-readiness.md) for recorded evidence and outstanding work; recheck it against the current commit before release.

No public release has been made. Finish the documented outstanding work, independent security review, and successful cross-platform CI before authorizing a release. Review the packed contents (`npm pack --dry-run`), version, changelog, license, npm name and ownership. A registry 404 is not a reservation or guarantee that the name is permitted.

The `publish.yml` workflow is only for the initial publication and only runs on `main` when manually dispatched with the exact confirmation `PUBLISH`. It reruns quality checks and refuses to publish unless the npm registry returns 404 for the package name. Before use, configure npm trusted publishing for this specific repository and workflow and configure the GitHub `npm-release` environment with required reviewers. Reviewers must explicitly authorize the release. The workflow requests an OIDC token for provenance. A subsequent release requires a separately reviewed workflow change; do not remove the availability guard without verifying package ownership. Do not dispatch the workflow before release approval.

The workflow has not yet been exercised in GitHub and npm trust and environment protection are not configured by this repository. Do not treat it as verified release infrastructure.
