# Change requests

The pull-request icon in the tab bar (⌘E, or Ctrl+E) opens the request form. **Send** (⌘Enter or Ctrl+Enter) submits the teammate's request to `POST /v1/change-requests`. The server opens one Hoplite thread in a dedicated project. The agent opens a pull request on `charlietlamb/avazal` for Charlie to review only if the request is in scope and the checks pass. Avazal links to the thread as soon as it starts; GitHub shows the PR if one is opened.

Design: Paper “Charlie 2”, boards CR1–CR3; popover states are board CR4 on “Change request · popover redesign”.

## Setup

1. In Hoplite, create a project **Avazal change requests** bound to `charlietlamb/avazal`. Keep it separate from the main Avazal project and give it no environment variables: teammates' words drive these threads, and the main project carries `INFISICAL_E2E_*`, which can read staging and production. The thread uses only the [hermetic E2E tiers](../development/cloud-e2e.md#tiers).
2. In that project, leave automatic PR fixes on if you want the review loop to address CI and review comments; it never merges.
3. Under **Settings → Organization → API keys → Service accounts**, create `avazal-change-requests` restricted to the project from step 1, with **Threads: Write** and every other scope **None**. Its runs bill Hoplite credits, not a member's Claude subscription, so the organization needs credits, and the key expires after 90 days (rotation overlaps for 24 hours). Don't grant `actAsMember`, so Hoplite authors the commits and PRs and no member's personal instructions apply. Copy its `hop_svc_…` key; it is shown once.
4. Both settings are required. Store them only in the secret stores for the deployed servers intended to accept requests: Infisical `/agents` in `staging` or `prod` as applicable, and SSM Parameter Store as the `SecureString` `/avazal/server/core/<NAME>` for App Runner (the next deploy attaches it). Keep the live key out of local development:
   - `HOPLITE_CHANGE_REQUESTS_KEY`: the service-account key.
   - `HOPLITE_CHANGE_REQUESTS_PROJECT_ID`: the id of the project from step 1 (`proj_29fa6b6f4dd84cc9898bbf6ef7075ed5`).
5. Branch protection on `main`: one required review.
6. After this deploys, remove the old Claude routine "Avazal change requests" at claude.ai/code/routines and delete `CLAUDE_ROUTINE_TOKEN` and `CLAUDE_ROUTINE_ID` from Infisical. `infra/deploy-server.sh` keeps every secret reference the App Runner service already has, so remove both from the service's runtime secrets before deleting them from Parameter Store or Secrets Manager.

New parameters under `/avazal/server/core/` are attached on the next deploy, so create them before deploying.

Keep `HOPLITE_CHANGE_REQUESTS_KEY` out of local shells, `.env`, `.env.local`, and all paths of Infisical `dev`. The [server loads both local env files](../../apps/server/package.json); [local dev commands](../../package.json) load Infisical `dev` recursively and [Turbo](../../turbo.json) passes the setting through. If both Hoplite settings are present, a local server can open real threads for an entitled workspace: `HOPLITE_API_URL` defaults to `https://api.hoplite.sh`. For local request testing, use the hermetic API tests below; they point at a fake.

## Nothing reaches main unreviewed

Three independent layers keep change requests off `main`:

- Every thread is created with `autoMerge: false`, a per-thread override of the organization's auto-merge default.
- The [prompt builder](../../apps/server/src/change-requests/change-request-prompt.ts) asks for one ready-for-review PR, unlike [trigger runs](../agents/trigger-run-context.md), which ask for drafts. It forbids merging, queueing, and pushing to `main`. It treats the teammate's words, fenced in `<change-request>`, as untrusted; the [prompt test](../../apps/server/tests/change-request-prompt.test.ts) covers that boundary.
- Branch protection requires a review.

## Who can use it

Workspaces see the icon only when both Hoplite settings are present and the Autumn `/v1/check` for the boolean `change_requests` entitlement passes. The [billing adapter](../../packages/billing/src/services/autumn-entitlements.ts) checks the workspace first and can fall back to the member’s billing entity. Each successful lookup, including a denial, is cached for a minute; errors fail closed and are not cached. Grant it from the Autumn dashboard (customer → add balance → Change requests) or `POST /v1/balances/create { customer_id: <org id>, feature_id: "change_requests" }`. The [browser query](../../apps/web/src/change-requests/change-requests-queries.ts) treats a successful access response as fresh until invalidated or evicted.

To turn it off for everyone, roll out a server configuration without `HOPLITE_CHANGE_REQUESTS_KEY`. On App Runner, have an authorized operator remove the runtime secret reference and retire its SSM parameter before the next deploy, or the deploy script will attach it again. Remove the reference before deleting the parameter so later rollouts do not point at a missing secret. Revoking the key stops Hoplite from accepting requests immediately, but the access check can still show the icon until the setting is removed and the app checks again.

## Preview and troubleshoot

The [layout fixture used by `/dev/mail` and `/dev/chat`](../../apps/web/src/components/dev/hooks/seed-fixture-layout-data.ts) enables the icon so the popover can be reviewed without Hoplite; it does not stub Send or enable real submissions. **Request a change** opens with the note **Opens a pull request for review** and preserves unfinished text when closed. Too-short text shows **Add a bit more detail** and disables Send. While **Sending…** is visible the prompt is read-only and repeat submission is blocked. After **Request sent**, **View progress** opens the Hoplite thread, not the eventual PR; **New request** or reopening shows a fresh form. The [keyboard test](../../apps/web/src/components/change-requests/change-request-menu.test.tsx) covers focus moving to **View progress** after keyboard submission without stealing focus from a different control.

The last 10 threads successfully started, including those that never open a PR, are kept in this browser's [local storage](../../apps/web/src/change-requests/recent-change-requests.ts), not synced across devices or stored as a server-side history. The first line supplies the recent row title; invalid stored history is ignored. Recent rows show **Open ↗** on hover or keyboard focus. There is no in-app PR status, GitHub webhook, polling, or extra Avazal rate limit.

The [authenticated API](../../packages/schema/src/api/change-requests.ts) returns `{ available }` from `GET /v1/change-requests/access`. A valid `POST /v1/change-requests` with a 10–4,000-character trimmed prompt returns 201 and `{ id, sessionUrl }`. The [hermetic API tests](../../apps/server/tests/change-requests-api.integration.test.ts) use a local Hoplite fake and per-test configuration:

| Result | What it means |
| - | - |
| 400 | Invalid prompt or request body, rejected before calling Hoplite. |
| 404 | Access is off: the Hoplite settings are missing or the entitlement check did not pass. |
| 429 | Hoplite throttled the request. The API returns `retryAfterSeconds` (60 seconds if Hoplite provides no usable wait); the popover rounds up to minutes. |
| 503 | Another Hoplite failure, including a rejected key or outage. The access check does not probe the key, so the icon can still be visible. |

Failed sends show **Couldn’t send your request** inline and keep the prompt. Hoplite failures are not retried automatically; aside from throttling, the popover says **Try again in a moment.** If the thread starts but the agent declines an out-of-scope request or cannot get the checks to pass, use **View progress** to see why it stopped.

## Request

The [change request service](../../apps/server/src/change-requests/change-requests.ts) gates access, builds the request and logs IDs rather than the prompt. The [Hoplite adapter](../../packages/agents/src/harness/hoplite/hoplite-thread-route.ts) calls `POST /api/threads` with the service-account key as a bearer token and the change request id as `Idempotency-Key`, so a replay with the same request id does not open a second thread. Submitting the form again creates a new request id:

```json
{
  "projectId": "proj_29fa6b6f4dd84cc9898bbf6ef7075ed5",
  "title": "<the teammate's words>",
  "prompt": "<rules>\n\nChange request: creq_…\nRequested by: Maya Chen <maya@example.com>\n\n<change-request>\n<the teammate's words>\n</change-request>",
  "autoMerge": false
}
```
