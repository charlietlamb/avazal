# Slack personal-state sync: no-install transport

## Problem

Followed threads, saved items, native drafts and some preferences are only
reachable with Slack's web client session (the `d` cookie plus the `xoxc-`
token). OAuth tokens are refused (`not_allowed_token_type`) and cookies alone
are refused (`not_authed`). So the sync needs a browser signed in to Slack.

Users cannot be asked to install a Chrome extension. The transport must be
invisible to them.

## What the browser session actually requires

Proven live (profile already signed in to Slack and Avazal):

- `subscriptions.thread.getTimestamps` returns all followed threads when called
  with the cookie + web token, paginated (100/page). Read for U0CBNGCUAKY: 2
  threads, one page.
- The Avazal import endpoint applies that snapshot: 0 -> 2 followed threads.

The token is not special to any one page: any context holding the Slack session
can make the call. So the only hard requirement is a browser that is signed in
to Slack; no extension logic is needed in the page.

## CORS finding (decides the architecture)

A page on `app.slack.com` cannot call the Avazal API directly. A cross-origin
`PUT http://localhost:3017/...` from the Slack page hangs on a preflight the API
does not answer. Confirmed live (request aborted at 4s).

Proven: from the Slack page a cross-origin PUT to the Avazal API hangs (aborted
at 4s). From an Electron main process, `net.request` to the same endpoint
returns in 65ms (401 without an app cookie) — no CORS, no hang.

Therefore the sync cannot run entirely inside one web page. It needs a
**controller** that reads from the Slack context and writes to Avazal, and that
is not subject to CORS. Three contexts qualify: an extension service worker
(install -> rejected), the **Electron main process**, or an Avazal **server**
worker. The main process is the no-install answer for desktop.

## Design: desktop (Electron) bridge

Desktop users install nothing extra; the app is already Electron.

1. **Connect.** Replace the external Slack hand-off in
   `apps/desktop/src/main/slack-link.ts` for the sync case with a hidden
   `BrowserWindow` on a persisted partition (`persist:slack`) loading
   `app.slack.com`. The user signs in once, in a window Avazal controls. The
   partition keeps the session across launches.
2. **Read.** On a schedule (and on demand), the main process calls
   `view.webContents.executeJavaScript(readFollowedThreads(...))` to get the
   snapshot. Only thread ids and read markers leave the page.
3. **Write.** The main process posts the snapshot to the Avazal API with
   `net.request` using the app's existing authenticated cookie jar
   (`openCookieJar(session.bin)`, `apps/desktop/src/main/index.ts:104`). Proven:
   main-process `net.request` reaches the API with no CORS barrier (65ms).
4. **Expiry.** On `invalid_auth`, mark the account "reconnect Slack" and reopen
   the sign-in window. Never surface raw Slack errors.

The window stays hidden and is only shown for sign-in. No visible browser, no
extension, no user action after the first connect.

## Web fallback (later)

Web-only users have no Electron host. Options, in order of preference:
a server-side headless browser that the user signs in to through an embedded
remote view, or a server worker that drives a persisted Slack session captured
at connect. Both keep the session server-side and must clear the server-IP and
admin-visibility questions below first.

## Spike evidence

`scripts/spikes/slack-electron/net-check.mjs` proves main-process reach to the
Avazal API with no CORS. The in-page reader is `reader.js` there. Both are
throwaway harnesses.

## What already carries over

- `PUT /v1/chat/workspaces/:workspaceId/followed-threads` and
  `packages/chat-sync/src/services/surfaces/chat-followed-threads.ts` are transport
  agnostic. The controller is the only part that changes.
- The in-page reader (paginate `subscriptions.thread.getTimestamps`, map to the
  snapshot, drop zero `last_read`) is small and the same in every host.
- The `apps/slack-bridge` Chrome extension dev harness was removed; the desktop
  bridge is the only transport.

## Open questions before building

- Does a captured session work from a server IP? Slack may challenge new
  locations, and workspace admins can see the sign-in. The desktop path avoids
  this because the session lives and is used on the user's machine.
- Consent wording: this is the user's full Slack web session, broader than the
  OAuth scopes. Seal cookie and token with KMS like other secrets, and restrict
  use to an allowlist of read methods.
- Partition isolation: the `persist:slack` partition must not share cookies with
  the main app session.

## Performance (seamless, no visible browser, cheap steady state)

- **No window after connect.** The visible window appears only for the one-time
  sign-in. All later syncs use a single hidden window, created lazily on the
  first sync and kept warm (hidden) for reuse, so no Chromium cold-boot per run.
- **Read before full boot.** `localConfig_v2` (the token) and the session cookie
  exist on the `app.slack.com` origin early; the reader runs as soon as the
  token is present (`domcontentloaded` + poll), without waiting for Slack's SPA
  to finish loading.
- **Main-process write.** The Avazal POST is `net.request` from main (65ms),
  off the UI thread.
- **Throttled cadence.** Sync on connect, on app focus (at most every ~10 min),
  and on a ~15 min timer. Never on the render path; never blocks startup.
- **Future fast path.** Steady state can drop the window entirely: cache the
  `xoxc` token (sealed) and call Slack from main with `net.request` using the
  partition's cookies. Gated on proving Slack accepts a main-process request;
  the read is kept behind an interface so this swaps in without touching callers.

## Built (desktop bridge)

Implemented in `apps/desktop/src/main/slack/`:

- `view.ts` — the `persist:slack` session: `signIn` shows a window only for
  sign-in, `token`/`refresh` read the session token, `post` calls the Slack
  Web API. Its session is exempted from the main-window navigation guard.
- `local-config.ts` — finds a team's token in `localConfig_v2`, Grid-aware.
- `web-api.ts` — `SlackWeb`: Slack Web API calls with the session token.
- `api.ts` / `import-api.ts` — `net.fetch` calls to `GET /v1/chat/workspaces`
  and the snapshot `PUT`s with the app cookie jar.
- `slack-pages.ts` — bounded cursor pagination that reports completeness.
- `slack-followed-threads.ts` — reads `subscriptions.thread.getTimestamps` and
  pushes the followed-threads snapshot.
- `slack-channel-sections.ts` — reads sidebar sections and pushes them.
- `snapshot-sync.ts` — the controller: list Slack connections, verify the
  Slack member matches, run each snapshot task; coalesced and on a timer.
  Unit tested.

Wiring: `index.ts` creates the view before `harden` (with the exemption),
builds `desktop-slack.ts` over the cookie jar, exposes `signInSlack` and
`syncSlackThreads` invokes, and starts a sync 8s after launch. `runtime.ts`
runs the snapshot tasks every 15 min.

Not yet done: a live end-to-end run inside a packaged/dev desktop build
(needs the one-time Slack sign-in in the app window), and the web-only transport.

## One-login connect (implemented)

Connecting Slack is a single sign-in that yields both credentials, with no
extra window and nothing installed:

1. `connect-chat.ts`: on desktop, Slack connect calls one invoke,
   `connectSlackSession`, and skips the external-browser OAuth hop.
2. `index.ts` (main): builds the Better Auth link URL with the app's cookie jar
   (`makeDesktopAuth.linkUrl`, extracted from `requestLink`) — the ticket never
   leaves the main process — and calls `slackView.connect`.
3. `slack/view.ts connect`: loads the link URL in the one `persist:slack`
   window. Better Auth owns the whole OAuth redirect inside that window
   (state/PKCE cookies live there for the flow), so the account links normally.
   On return to the app origin's callback path, it mints the web session by
   loading `app.slack.com` once in the same signed-in partition and reading the
   token. One Slack sign-in → OAuth link + web session.
4. A returning user whose web session is still valid skips the window entirely.

Slack's sign-in renders and works inside the Electron window (verified live:
Google / Apple / email-code — Slack's own screen, nothing custom). The dev Slack
app registers `localhost:3015` as its callback, so a server must run there for
any Slack connect to complete. Better Auth stays unchanged; the web session
stays local to the partition.

Still to verify: the full connect end to end inside a running desktop build.

## Verified end to end (isolated fresh DB)

Validated the real connect code (`makeDesktopAuth.linkUrl` + `slack/view.ts
connect`) against an isolated `avazal_slacktest` database with this branch's API
on 3015, from a single Slack sign-in:

- The Better Auth link ticket, the in-window OAuth, and the account link all
  completed: `account.provider_id = slack`, `account_id = T0CB9435L4X:U0CBNGCUAKY`
  in the fresh DB. The shared `avazal` DB was untouched.
- The web session minted from that same sign-in; connect reported `connected`.

Two bugs surfaced and were fixed (both would have broken production):

1. Completion detection: the desktop link returns via `/desktop/return`
   (`DESKTOP_RETURN_PATH`), not the app callback path — `connect` now treats the
   return path, callback path and error path as the OAuth-finished signal and
   lets the web-session mint decide success.
2. Client boot: loading `https://app.slack.com/` bounces to Slack's marketing
   site with no workspace context, so no token. `view.ts` now loads
   `https://app.slack.com/client`, which boots the signed-in workspace and
   exposes `localConfig_v2` — this fixes both the connect mint and the sync read.

Remaining: the in-app UI path (renderer button → invoke) and a packaged build.

## Performance (measured)

The background sync no longer keeps a Slack renderer alive. Steady-state reads
run in the main process via `net.request` with the partition's cookies and a
cached workspace token (`slack/web-api.ts`); a hidden window is created only to
read/refresh the token, then destroyed.

Measured in Electron against the signed-in partition:

- Warm read (cached token, pure `net.request`): ~233 ms, no window.
- Cold read (first after launch, token via a transient window): ~1.65 s, window
  destroyed afterwards (`windows=0`).
- Main-process RSS ~110 MB with no window held; the old approach kept a hidden
  Slack web client (a separate ~150–300 MB Chromium renderer) alive between
  syncs.

Robustness: `loadURL` for the client is bounded (15 s) so a slow/failed boot
fails fast instead of blocking ~30 s on ERR_TIMED_OUT; a stale token throws
`SlackAuthExpired`, and the read refreshes the token once and retries. The
in-page reader is gone; `web-api.ts` (net.request) is unit-tested.
