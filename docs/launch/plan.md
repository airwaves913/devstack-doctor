# Launch plan

Status: draft; no external posts have been published. Launch only after the README, installation, release artifact, security review, and cross-platform CI match the claims below. Confirm each community's rules and seek explicit approval before posting. Do not schedule bulk posts or manipulate engagement. Invite feedback, respond to questions, and disclose limitations and maintainer availability.

## Reddit

**Title:** Building a local CLI for catching common project configuration mistakes

I've been working on DevStack Doctor, an open-source TypeScript CLI that checks a project for selected configuration problems without running the project's scripts. It can produce JSON, Markdown, and SARIF reports. The current checks are deliberately limited, and I'd value examples of false positives or missing checks. The contributor guide explains how to add a rule. https://github.com/airwaves913/devstack-doctor

## Hacker News

**Title:** Show HN: DevStack Doctor – local configuration diagnostics

DevStack Doctor scans selected project configuration files locally and reports potential mistakes with suggested remedies. It does not execute project scripts. The first implementation covers a limited set of Node, Git, Docker, and framework conventions; it's not a security audit. I'd welcome scrutiny of the check design and filesystem safety. https://github.com/airwaves913/devstack-doctor

## Dev.to

**Title:** Catching configuration mistakes before they reach CI

Small configuration mistakes can be difficult to spot in generated or rapidly assembled projects. DevStack Doctor is a local TypeScript CLI that reports a curated set of potential problems and provides machine-readable output. Its checks are conservative but incomplete, and its health score is not a security rating. The project includes a guide for writing checks, and contributions with realistic positive and negative examples are welcome. https://github.com/airwaves913/devstack-doctor

## Product Hunt

**Tagline:** Local diagnostics for your development stack.

DevStack Doctor checks selected project files for configuration issues and offers actionable suggestions. It runs locally and can emit JSON, Markdown, and SARIF. The initial rules have limited coverage; please review each finding and share cases that are inaccurate. https://github.com/airwaves913/devstack-doctor

## GitHub Discussions

**Title:** Which configuration mistakes should we detect next?

We are prioritizing checks that solve real problems without excessive false positives. Please describe a reproducible issue, the affected tools, a safe configuration, and how you would fix it. Avoid sharing credentials or private project files. The contributor backlog contains starting points. https://github.com/airwaves913/devstack-doctor/blob/main/docs/contributor-backlog.md

## LinkedIn

I'm working on DevStack Doctor, an open-source local CLI for identifying selected configuration issues in software projects. It produces human-readable and machine-readable reports without running the target project's scripts. It's an early project and feedback on check accuracy and contributor experience would be valuable. https://github.com/airwaves913/devstack-doctor

## X

Building DevStack Doctor: a local CLI for selected project configuration checks, with JSON, Markdown, and SARIF output. Early-stage and not a security audit. Feedback and focused contributions welcome. https://github.com/airwaves913/devstack-doctor
