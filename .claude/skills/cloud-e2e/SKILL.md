---
name: cloud-e2e
description: Run Avazal's web, Electron, integration, or provider checks from a cloud agent or locally without Docker. Use for end-to-end QA, E2E setup or secret failures, and isolated macOS verification.
---

# Cloud end-to-end validation

- Start with the smallest hermetic check that covers the change: `bun run test:e2e [specs]`, `bun run test:e2e:desktop [specs]`, or `bun run test:integration [group]`. These need no secrets or Docker. Use the [session setup](../../../docs/development/cloud-e2e.md#starting-a-session) on a fresh machine and the [hermetic stack runbook](../../../docs/development/cloud-e2e.md#hermetic-stack) for parallel runs, quarantine, screenshot baselines, and teardown logs. Use private local services for parallel integration runs so the leak check doesn't see another run's resources.
- For interactive web QA, use [managed Preview](../../../docs/development/cloud-e2e.md#on-demand-hoplite-preview); for a full layout sweep, use [layout-shifts](../../../.agents/skills/layout-shifts/SKILL.md).
- Use live providers only when the acceptance check needs them: [provider contracts](../../../docs/development/cloud-e2e.md#provider-contracts) can skip their live assertions; run `bun run test:slack-session` before the [real-Slack tier](../../../docs/development/cloud-e2e.md#real-slack-tier). Keep secrets out of output and artifacts, and never retry through a sign-in challenge. If live access or isolated macOS is unavailable, run the fake-backed checks and report what they cannot prove.
- Keep visible Electron off Charlie's working desktop. The [macOS runner](../../../docs/development/cloud-e2e.md#namespace-without-a-browser-login) tests committed `HEAD`; never pass `--stop` for the shared Devbox. Never run Compose from a worktree or target the development database with hermetic tests.
- See the server runbook for [read-only AWS diagnosis](../../../docs/runbooks/deploy-server.md#read-only-production-diagnosis) and [landing, deployment, and rollback](../../../docs/runbooks/deploy-server.md#landing-a-verified-change). QA alone does not authorize a deploy.
- Finish what the cloud session can verify. For the rest, follow the [local handoff](../../../docs/development/cloud-e2e.md#local-follow-ups): record the exact command and what result to check in an authorized local session.
