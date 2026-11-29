# Change requests

Status: built. Design: Paper "Charlie 2", boards CR1–CR3; the popover states are board CR4 on the page "Change request · popover redesign". Setup: `docs/runbooks/change-request-routine.md`.

A pull-request icon in the tab bar (⌘J) opens a popover. A teammate describes a change and presses Send. The server fires a Claude Code routine once; Claude edits `charlietlamb/avazal` on `claude/cr-<id>` and opens a PR. Avazal links to the Claude session; GitHub shows the PR.

## Scope

In: icon, popover, Send; one endpoint that fires the routine; recent requests kept in localStorage on each device; repo setup so cloud sessions follow our rules.

Out: database table, PR status in the app, GitHub webhook, polling, our own rate limiting.

## Server

- `GET /v1/change-requests/access` → `{ available }`: the routine is configured and the workspace has the `change_requests` boolean feature in Autumn (`/v1/check`, cached for a minute, fails closed).
- `POST /v1/change-requests { prompt }` (10–4,000 chars) → 201 `{ id, sessionUrl }`; 404 without the entitlement; 429 `RateLimited` with `retryAfterSeconds` when the routine's hourly cap is hit; 503 when the routine fails or isn't configured.
- `apps/server/src/change-requests/`: `change-requests-config.ts` (Config), `routine-client.ts` (fires once, 10s timeout, never retried: there's no idempotency key), `routine-payload.ts` (the fire text), `change-requests.ts` (gate, id, requester, fire, ids-only logs).
- The service is provided to its handler group in `routes/api.ts`, so tests set config per test with a `ConfigProvider` and a `Bun.serve` routine fake.

## Web

- `apps/web/src/change-requests/`: API calls, access query, `useStartChangeRequest`, `useChangeRequestForm` (owned by the menu, so a draft survives closing the popover), recent list (last 10, schema-decoded, bad storage ignored), error reason.
- `apps/web/src/components/change-requests/`: `ChangeRequestMenu` (mounted in `tab-bar.tsx`), `ChangeRequestForm`, `ChangeRequestSent`, `ChangeRequestRecent`, `ChangeRequestRow`.
- Popover states (CR4): compose ("Request a change" header, "Opens a pull request for review" note); too short ("Add a bit more detail", Send disabled); sending (spinner, prompt read-only); failed (`DialogFailure` "Couldn’t send your request" with the reason); sent ("Request sent", the prompt, View progress ↗ to the session and New request). Reopening after a send shows the form again. Recent rows swap the age for "Open ↗" on hover and focus.
- `/dev` routes force access on, so the icon previews without a routine.

## Cloud agent

- `CLAUDE.md`: imports `AGENTS.md`, points at the skills, repo rules, checks.
- `code-standards` vendored into `.agents/skills` and linked from `.claude/skills`; `effect`, `effect-composition`, `charlie` were already there.
- The routine's saved prompt and setup script live in the runbook.

## Config

| name | secret | notes |
|---|---|---|
| `CLAUDE_ROUTINE_TOKEN` | yes | routine API trigger token |
| `CLAUDE_ROUTINE_ID` | no | `trig_…` |
| `CLAUDE_ROUTINE_API_URL` | no | defaults to `https://api.anthropic.com`; tests point it at the fake |
