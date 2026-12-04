# Change requests

The pull-request icon in the tab bar (⌘E, or Ctrl+E) opens the request form. **Send** (⌘Enter or Ctrl+Enter) submits the teammate's request to `POST /v1/change-requests`. The server opens one Hoplite thread in a dedicated project. The thread is instructed to open a pull request on `charlietlamb/avazal` for review only if the request is in scope and the checks pass. Avazal links to the thread as soon as it starts; GitHub shows the PR if one is opened.

Design: Paper “Charlie 2”, boards CR1–CR3; popover states are board CR4 on “Change request · popover redesign”.

## Setup

1. In Hoplite, create a project **Avazal change requests** bound to `charlietlamb/avazal`. Keep it separate from the main Avazal project and give it no environment variables: teammates' words drive these threads, and the main project carries `INFISICAL_E2E_*`, which can read staging and production. The thread uses only the [hermetic E2E tiers](../development/cloud-e2e.md#tiers).
2. In that project, leave automatic PR fixes on if you want the review loop to address CI and review comments; it never merges.
3. Under **Settings → Organization → API keys → Service accounts**, create `avazal-change-requests` restricted to the project from step 1, with **Threads: Write** and every other scope **None**. Its runs bill Hoplite credits, not a member's Claude subscription, so the organization needs credits, and the key expires after 90 days (rotation overlaps for 24 hours). Don't grant `actAsMember`, so Hoplite authors the commits and PRs and no member's personal instructions apply. Copy its `hop_svc_…` key; it is shown once.
4. The [server requires both settings](../../apps/server/src/change-requests/change-requests-config.ts). Store them only in the secret stores for the deployed servers intended to accept requests: Infisical `/agents` in `staging` or `prod` as applicable, and SSM Parameter Store as the `SecureString` `/avazal/server/core/<NAME>` for App Runner (the next deploy attaches it). Keep the live key out of local development:
   - `HOPLITE_CHANGE_REQUESTS_KEY`: the service-account key.
   - `HOPLITE_CHANGE_REQUESTS_PROJECT_ID`: the id of the project from step 1 (`proj_29fa6b6f4dd84cc9898bbf6ef7075ed5`).
5. Branch protection on `main`: one required review.
6. Once the Hoplite rollout is verified, have an authorized operator retire the old Claude routine "Avazal change requests" at claude.ai/code/routines and its `CLAUDE_ROUTINE_TOKEN` and `CLAUDE_ROUTINE_ID` settings. For App Runner, use the same remove-reference-then-retire sequence below; remove the old settings from Infisical as well.

New parameters under `/avazal/server/core/` are attached on the next deploy, so create them before deploying.

Never put the live `HOPLITE_CHANGE_REQUESTS_KEY` in `.env`, `.env.local`, a local shell used for development, or any path of Infisical `dev`. The [server loads both local env files](../../apps/server/package.json); [local dev commands](../../package.json) load Infisical `dev` recursively and [Turbo](../../turbo.json) passes the environment through. If both Hoplite settings are present, a local server can open real threads: `HOPLITE_API_URL` defaults to `https://api.hoplite.sh`. For local request testing, use the hermetic API tests below; they point at a fake.

## Nothing reaches main unreviewed

Three safeguards keep the automated flow at a PR. The prompt is guidance for the agent, not a substitute for branch protection:

- Every thread is created with `autoMerge: false`, a per-thread override of the organization's auto-merge default.
- The [prompt builder](../../apps/server/src/change-requests/change-request-prompt.ts) asks for one ready-for-review PR, unlike [trigger runs](../agents/trigger-run-context.md), which ask for drafts. It forbids merging, queueing, and pushing to `main`. It treats the teammate's words, fenced in `<change-request>`, as untrusted; the [prompt test](../../apps/server/tests/change-request-prompt.test.ts) covers that boundary. The PR body starts with the request ID and requester, then quotes the request and records changes, assumptions, and checks.
- Configure branch protection to require a review as in [Setup](#setup); the prompt reserves review and merge for Charlie.

## Who can use it

When both Hoplite settings are present, the server checks the boolean `change_requests` entitlement for both access and submission. With Autumn configured, the [billing adapter](../../packages/billing/src/services/autumn-entitlements.ts) calls `/v1/check` for the workspace first. If that does not grant access, it checks the member’s billing entity if one exists. Each lookup caches grants and denials for one minute; an errored lookup grants nothing and is not cached. With no `AUTUMN_SECRET_KEY`, [billing is off](../../packages/billing/src/services/autumn-billing.ts) and entitlements are allowed, so keep Autumn configured wherever access must be restricted. Grant workspace access from the Autumn dashboard (customer → add balance → Change requests) or `POST /v1/balances/create { customer_id: <org id>, feature_id: "change_requests" }`. The [browser query](../../apps/web/src/change-requests/change-requests-queries.ts) treats a successful access response as fresh until invalidated or evicted; this is separate from the server’s one-minute cache.

To turn it off for everyone, have an authorized operator roll out a server configuration without `HOPLITE_CHANGE_REQUESTS_KEY` (or without the project ID). On App Runner, coordinate with other deploy operators: remove the setting from the runtime secret references and from runtime variables if it was configured there, wait for the App Runner update to succeed, then retire the backing SSM parameter before resuming regular deploys. The [deploy script](../../infra/deploy-server.sh) preserves existing references and attaches parameters under `/avazal/server/core/`, so either one left behind can keep or restore the setting. Do not delete a parameter while the service still references it. Verify a fresh access check returns `{ available: false }`. Revoking the key stops Hoplite from accepting requests but does not turn off access: the server does not validate the key for that check. After removing configuration, a browser can still show the cached icon until it checks again.

## Preview and troubleshoot

The [layout fixture used by `/dev/mail` and `/dev/chat`](../../apps/web/src/components/dev/hooks/seed-fixture-layout-data.ts) seeds the icon’s access state, not the submission endpoint. **Send** still calls the real endpoint and can create a Hoplite thread if the backend is configured and the session is entitled. Inspect the form on an isolated stack and exercise submissions against the hermetic fake below. **Request a change** opens with the note **Opens a pull request for review** and preserves unfinished text when closed. Too-short text shows **Add a bit more detail** and disables Send. While **Sending…** is visible the prompt is read-only and repeat submission is blocked. **Request sent** shows the submitted prompt and **View progress**, which opens the Hoplite thread, not the eventual PR. **New request** or reopening shows a fresh form. The [keyboard test](../../apps/web/src/components/change-requests/change-request-menu.test.tsx) covers focus moving to **View progress** after keyboard submission without stealing focus from a different control.

The last 10 threads successfully started, including those that never open a PR, are kept in this browser's [local storage](../../apps/web/src/change-requests/recent-change-requests.ts), not synced across devices or stored as a server-side history. The recent row title is the first line, capped at 80 characters; invalid stored history is ignored. Recent rows show **Open ↗** on hover or keyboard focus. There is no in-app PR status, GitHub webhook, polling, or extra Avazal rate limit.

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
