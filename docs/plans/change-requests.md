# Change requests

Status: built. Design: Paper "Charlie 2", boards CR1–CR3. Setup: `docs/runbooks/change-requests.md`.

A pull-request icon in the tab bar (⌘E) opens a popover. A teammate describes a change and presses Send. The server opens a Hoplite thread in the change-requests project; the agent edits `charlietlamb/avazal` and opens a PR that Charlie reviews and merges. Avazal links to the Hoplite thread; GitHub shows the PR.

## Scope

In: icon, popover, Send; one endpoint that opens the thread; recent requests kept in localStorage on each device; repo setup so cloud agents follow our rules.

Out: database table, PR status in the app, GitHub webhook, polling, our own rate limiting.

## Server

- `GET /v1/change-requests/access` → `{ available }`: Hoplite is configured and the workspace has the `change_requests` boolean feature in Autumn (`/v1/check`, cached for a minute, fails closed).
- `POST /v1/change-requests { prompt }` (10–4,000 chars) → 201 `{ id, sessionUrl }`; 404 without the entitlement; 429 `RateLimited` with `retryAfterSeconds` when Hoplite rate-limits; 503 when Hoplite fails or isn't configured.
- `packages/agents/src/harness/hoplite/hoplite-thread-route.ts` creates the thread with `autoMerge: false` and the change request id as `Idempotency-Key`.
- `apps/server/src/change-requests/`: `change-requests-config.ts` (Config), `change-request-prompt.ts` (rules plus the fenced request), `change-requests.ts` (gate, id, requester, start, ids-only logs).
- The service is provided to its handler group in `routes/api.ts`, so tests set config per test with a `ConfigProvider` and a `Bun.serve` Hoplite fake.

## Web

- `apps/web/src/change-requests/`: API calls, access query, `useStartChangeRequest`, recent list (last 10, schema-decoded, bad storage ignored), error text.
- `apps/web/src/components/change-requests/`: `ChangeRequestMenu` (mounted in `tab-bar.tsx`), `ChangeRequestForm`, `ChangeRequestRecent`, `ChangeRequestRow`.
- `/dev` routes force access on, so the icon previews without Hoplite.

## Config

| name | secret | notes |
|---|---|---|
| `HOPLITE_CHANGE_REQUESTS_KEY` | yes | `hop_svc_…` service-account key, Threads: Write only |
| `HOPLITE_CHANGE_REQUESTS_PROJECT_ID` | no | id of the dedicated project (`proj_29fa6b6f4dd84cc9898bbf6ef7075ed5`) |
| `HOPLITE_API_URL` | no | defaults to `https://api.hoplite.sh`; tests point it at the fake |
