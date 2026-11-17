# Internal SOC 2 readiness audit

Date: 2026-11-17. Scope: everything in this repository (`apps/*`, `packages/*`, `infra/`, `.github/`, `docs/`). Method: static review of code, infra scripts and runbooks, plus read-only GitHub API calls. Nothing was run against production, and the live AWS, Neon, Vercel, Infisical and GitHub settings were not visible, so anything configured only in a console is marked **unverified**.

This is a readiness review, not an attestation. SOC 2 Type II also needs months of evidence that controls operated; most of the organisational items below cannot be fixed in code.

Related: [trust plan](trust.md) (product privacy work, phases T1–T6), [encryption runbook](../runbooks/encryption-keys.md), [deploy runbook](../runbooks/deploy-server.md).

## Summary

| Area | Criteria | Rating |
|---|---|---|
| Encryption at rest | CC6.1 | Met |
| Logical access in code (guards, tenant scoping, webhooks, desktop hardening) | CC6.1–6.3 | Met |
| Authentication hardening (MFA, sessions, rate limits) | CC6.1 | Partial |
| Change management and CI | CC8.1 | **Gap** |
| Vulnerability management | CC7.1 | **Gap** |
| Monitoring, alerting and audit logging | CC7.2–7.3 | **Gap** |
| Incident response | CC7.3–7.5 | **Gap** |
| Backups and disaster recovery | A1.2–A1.3 | **Gap** |
| Disposal and deletion | CC6.5, P4 | **Gap** |
| Privacy notice accuracy and AI subprocessors | P1, C1, CC9.2 | **Gap** |
| Governance policies, vendors, people | CC1–CC5, CC9 | **Gap** (organisational) |

The engineering foundations are strong. Content is sealed per scope under KMS, and a test fails if a new column is neither sealed nor allow-listed. One middleware guards all dashboard routes. Webhooks verify signatures. The Electron windows are sandboxed. The gaps are mostly the process around the code: how changes reach production, what is watched, what is written down, and what happens to data at the end of its life.

## Findings

### 1. Change management (CC8.1): Gap

- **CI gate implemented.** Reusable `ci.yml` runs lint, typecheck, knip and unit tests on PRs, pushes to `main` and manual runs; server deploys require it to pass. Required branch checks still need repository-side enforcement.
- **Production deploys from a laptop.** The `update-local` skill describes a LaunchAgent (`com.avazal.main-watch`) that deploys every new `origin/main` commit to production every five minutes, running only typecheck and two test suites first.
- **CI deploy partially protected.** `deploy-server.yml` requires reusable CI and targets the `production` environment; required reviewers must be configured in GitHub for approval enforcement. Existing push/manual triggers and `SERVER_DEPLOY_ENABLED` behavior are unchanged. Static IAM user keys (`avazal-ci`, policy not in repo) and actions pinned by tag, not SHA remain.
- **No branch protection.** The GitHub API returns 403 for branch protection and rulesets on this plan. CODEOWNERS now names `@charlietlamb` globally and explicitly for workflow, infrastructure, auth, crypto and database paths; enforced owner reviews still need repository settings. There is no PR template or SECURITY.md, and merging straight to `main` is the working norm.
- **Met:** the deploy rolls back to the previous image automatically when `/healthz/deep` fails (`infra/deploy-server.sh`).

### 2. Vulnerability management (CC7.1, CC6.8): Gap

- Weekly Dependabot updates cover Bun and GitHub Actions, with grouped minor/patch updates. A separate dependency audit workflow runs `bun audit --audit-level=high` on PRs, `main`, manual runs and weekly; it does not gate server deploys. Secret scanning, SAST and image scanning remain missing. `oven/bun` is pinned by tag, not digest.
- **Met:** no secrets found in the current tree (history not scanned), `.env.example` is the only tracked env file, installs use `--frozen-lockfile`, and the server container runs as a non-root user.
- **Desktop releases are self-signed and not notarized.** `apps/desktop/scripts/variant.sh` defaults to a self-signed "Avazal Release" identity, which the workflow installs as a trusted root. Updates come from `downloads.avazal.com` with no separate signed manifest. Hardened runtime, Electron fuses and `allowDowngrade: false` are in place.

### 3. Logical access (CC6.1–6.3, CC6.6–6.7): Partial

**Met:**
- The single `Authentication` middleware covers dashboard routes, and agent keys re-check membership and scope on every request.
- Spot-checked repositories filter by organization and user.
- Slack (HMAC with a 300s window), Gmail push (JWT against JWKS) and calendar (constant-time token compare) webhooks verify their senders.
- The dev sign-in route is only registered when the sandbox is enabled, and only answers loopback.
- Electron windows run sandboxed with context isolation, and IPC checks the sender.

**Gaps:**
- **No MFA.** better-auth has no `twoFactor` or passkey plugin.
- **No explicit session lifetime, cookie attributes or auth rate limit.** The defaults are unverified. There is no inbound rate limiting or WAF on the public API.
- **Roles are defined but barely enforced.** `requirePermission` is used only for billing read and chat import. The `agent:manage`, `connection:*` and `audit:read` permissions have no server checks, and any member can mint an agent key with `mail:send`.
- **Agent keys never expire by default** (the maximum is 365 days, the default is none).
- **Offboarding is incomplete.** Removing a member disconnects their mailboxes and chat accounts, which revokes Gmail and Slack tokens best-effort, but a failed revoke is only logged, never retried. Sessions are not revoked.
- **The sandbox guard trusts `NODE_ENV`, which defaults to `development`.** `BETTER_AUTH_URL` and `AUTH_TRUSTED_ORIGINS` also fall back to dev values.
- **The desktop local MCP server has no bearer token.** It binds to loopback only.
- **Production access is broad.** The `avazal-e2e` Infisical identity can read staging and production (free plan, no per-environment roles). Branch builds of Avazal Dev run against production data.

### 4. Monitoring and audit logging (CC7.2–7.3): Gap

- No error tracking, APM, uptime checks or paging. CloudWatch logs are kept for 30 days.
- The KMS CloudTrail alarms (human `Decrypt`, key disable/delete) are written as prose in the runbook but not created by `infra/server.sh`.
- **No audit log.** There is no table for sign-ins, key create/revoke, role changes, member removal, connect/disconnect or staff access. These events exist only as log lines.
- Log redaction (`packages/crypto/src/log-redaction.ts`) is by key name. It misses `token`, `authorization` and `secret`, and doesn't cover free-text messages.

### 5. Incident response (CC7.3–7.5): Gap

There is no incident response plan, severity levels, on-call, status page, breach-notification procedure or post-mortem template. The runbooks cover deploy, encryption keys and the change-request routine only.

### 6. Availability, backups and DR (A1): Gap

- The only backup in the repo is `infra/backup-data-loss.sh`: CSV exports of tables a risky migration drops, written to a laptop. Neon point-in-time recovery and retention are unverified.
- The restore drill exists (`packages/crypto/src/rotation/restore-drill.ts`), but its log in the runbook is empty.
- RPO and RTO are not defined. KMS is single-region (us-east-2).
- **Met:** every SQS queue has a DLQ, health checks gate deploys, and S3 has public access blocked with SSE-S3.

### 7. Encryption and transport (CC6.1, CC6.7): Met, with Partials

- **Met:** content is sealed with AES-256-GCM under KMS-wrapped per-scope keys, with a CI-style test enforcing coverage; KMS admin requires MFA; the hourly key sweep is scheduled; the ALB uses TLS 1.2/1.3 and redirects port 80.
- OAuth tokens are encrypted by better-auth with the auth secret, not sealed under scope keys, so disconnect doesn't crypto-shred them.
- The ALB-to-container hop is plain HTTP.
- No HSTS, CSP, frame-ancestors, nosniff or referrer policy on the web app or API (only on attachment and image responses).
- The database `sslmode` depends on the connection string. Confirm `verify-full`.

### 8. Disposal, privacy and subprocessors (CC6.5, P, C1, CC9.2): Gap

- **No account or org deletion.** There is no account deletion, and `disableOrganizationDeletion: true` makes the key-destroying hook unreachable. There is no purge job for rows or attachments beyond the 30-day S3 expiry.
- **Inbox sorting sends email to Typesafe** (`packages/ai/src/services/jev/jev.ts`) for every synced email: sender, recipients, subject and a 4,000-character excerpt. There is no off switch and no documented no-training or zero-retention terms.
- **The privacy policy overstates current behaviour** (`apps/web/src/components/legal/privacy-policy.tsx`): no-training by every provider, revocation on disconnect, deletion within 30 days, account deletion, and logged production access. It also doesn't mention the Slack bridge. These items are tracked in [trust.md](trust.md) T1–T6.

### 9. Governance (CC1–CC5, CC9): Gap, organisational

Missing documents:
- information security policy, acceptable use and access control policy
- risk assessment and risk register
- vendor register and reviews (AWS, Neon, Vercel, Infisical, Google, Slack, Anthropic, Typesafe, Autumn, Namespace)
- quarterly access reviews
- onboarding and offboarding checklist
- security training and background checks
- BCP/DR plan
- management oversight record

## Cleanup plan

Ordered by what an auditor would flag first and what's cheapest to fix. "Code" items can be done in this repo; "Org" items need a decision or an account change.

**Do first (Critical)**
1. **Code:** add `.github/workflows/ci.yml` (ultracite, typecheck, knip, test) on pull requests and pushes. Make `deploy-server.yml` depend on it and add an `environment: production` with a required reviewer.
2. **Org:** retire the laptop LaunchAgent deploy and deploy only from CI. Get enforceable branch protection (GitHub Team, or a public repo) and require a PR and green CI on `main`. Change the "merge straight to main" habit to "merge via PR after CI".
3. **Code + Org:** correct the privacy policy to match today's behaviour, and either add an org-level off switch for Typesafe inbox sorting or sign a DPA with no-training terms and list Typesafe as a subprocessor.
4. **Org:** confirm Neon point-in-time recovery and retention, run the first restore drill and record it.

**Next (High)**
5. **Code:** add an append-only `audit_event` table and writes for auth, keys, roles, members, connections and sends, with an `audit:read`-gated reader.
6. **Code:** add error tracking and alerts (5xx rate, auth failures, DLQ depth), and create the KMS CloudTrail alarms in `infra/server.sh`.
7. **Code:** add MFA (TOTP, required for everyone), explicit session lifetime and cookie settings, and a DB-backed rate limit on sign-in, magic link and sign-up.
8. **Code:** enforce the existing permissions (`agent:manage`, `connection:*`, `audit:read`), revoke sessions and retry failed Slack/Gmail revokes on member removal, and default agent keys to 90 days.
9. **Code:** fail startup in production when `NODE_ENV`, `BETTER_AUTH_URL` or `AUTH_TRUSTED_ORIGINS` are unset.
10. **Code:** build account and org deletion, plus a purge job for rows and S3.
11. **Org:** write the incident response and breach-notification plan, set up on-call paging and a status page, and define RPO/RTO.
12. **Code + Org:** move CI to AWS OIDC, version the `avazal-ci` IAM policy in `infra/`, and split or upgrade Infisical so the e2e identity can't read production. Stop running branch builds against production data.
13. **Org:** sign desktop releases with an Apple Developer ID and notarize them.

**Then (Medium)**
14. **Code (dependency part implemented):** Dependabot and a separate scheduled `bun audit --audit-level=high` workflow are in place. Remaining: gitleaks (including history), CodeQL, actions pinned by SHA and the base image pinned by digest.
15. **Code:** add security headers (HSTS, CSP, frame-ancestors, nosniff, referrer policy) on the web app and API.
16. **Code:** add `token`, `authorization` and `secret` to log redaction, with a test.
17. **Code:** seal OAuth tokens under scope keys, use TLS from the ALB to the container, and require `sslmode=verify-full`.
18. **Code:** put a bearer token on the desktop local MCP server.

**Org, alongside**
19. Write the policy set, risk register, vendor register, access-review cadence, onboarding/offboarding checklist and security training record. Then choose a compliance platform (for example Vanta or Drata) and an auditor, and start the Type I and Type II evidence window.

## Not verified

- Live AWS state: IAM, alarms, WAF and CloudTrail.
- Neon backup settings and production `sslmode`.
- Vercel, Infisical and GitHub org settings (secret scanning returned null).
- better-auth's default session, cookie, rate-limit and API-key hashing behaviour.
- Whether a `mail:send` agent key bypasses human approval.
- Git history before the shallow clone.

Remediation plan for items 4–6 (audit log, access, deletion): [soc2-remediation.md](soc2-remediation.md).
