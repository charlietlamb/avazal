---
name: cloud-e2e
description: Use for web or Electron QA, E2E setup failures, integration tests, provider contracts, and isolated macOS checks.
---

# Cloud end-to-end validation

- Start with the smallest hermetic check that covers the change. Run `bun run test:e2e`, `bun run test:e2e:desktop`, or `bun run test:integration`; see the [runbook](../../../docs/development/cloud-e2e.md) for setup, test selection, and quarantine.
- For interactive web QA, use [managed Preview](../../../docs/development/cloud-e2e.md#on-demand-hoplite-preview); for a full layout sweep, use [layout-shifts](../../../.agents/skills/layout-shifts/SKILL.md).
- Use live providers only when the acceptance check needs them. Use test accounts, keep secrets out of output and artifacts, and never retry through a sign-in challenge. If live access or isolated macOS is unavailable, report what the hermetic checks cannot prove.
- Keep Electron off Charlie's working desktop. Never stop or delete the shared Devbox, run Compose from a worktree, or use the development database for hermetic tests.
- For production diagnosis, see [read-only AWS access](../../../docs/runbooks/deploy-server.md#read-only-production-diagnosis). Deploy and rollback instructions live in that runbook, not in the QA flow.
