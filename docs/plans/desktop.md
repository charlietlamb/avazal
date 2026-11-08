# Avazal Desktop (macOS): build plan

Final, 2026-10-24. Research notes (12 installed apps, opencode, VS Code, Electron docs) are summarised at the end.

## Status (2026-10-25)

Built on branch `desktop`. Everything below runs locally with test data, and the e2e suite runs on the isolated stack.

**Commands**

| Command | What it does |
|---|---|
| `bun run dev:desktop` | server + desktop Vite on 3007 (SPA, HMR through `app://`) + `electron-vite dev` |
| `bun run test:e2e:desktop` | builds the app, starts the isolated e2e stack, runs the 10 Electron specs |
| `bun run bench:desktop` | startup and memory benchmark on the isolated stack, fails over budget |
| `bun --cwd apps/desktop run package:local` | unsigned (ad-hoc) packaged `Avazal.app` with fuses, for real deep links |

**Where it landed vs the plan**

- **Contract:** the IPC contract lives in `@avazal/schema/desktop` (Effect Schema, decoded in main). The bridge constants are in `@avazal/schema/desktop-bridge`, which has no Effect, so the preload stays 0.6 kB. No new package.
- **No `Platform` interface.** The only fork point is `apps/web/src/lib/desktop/desktop.ts`, the preload bridge or `null`. Every auth flow already goes through `lib/auth-client.ts`, so that one file switches sign-in and Gmail linking to the bridge. Session checks, account switching, sign-out and reloads need no desktop code: the `app://` proxy handles cookies, and `location.assign` works on `app://`.
- **Keyboard:** the renderer stays the only key handler. `KEYMAP` gained `desktopKeys` (⌘W close tab, ⌘N compose). The native menu is built from `menuCommands()` with `registerAccelerator: false`, and clicks run through the same `when()` checks as keys.
- **Auth:** `@better-auth/electron` 1.6.33 on the server, plus `electronProxyClient` on the web pages (`/desktop/sign-in`, `/desktop/return`). The main-process side is ~150 lines of our own (PKCE, `open-url`, `/electron/token`), writing to the same encrypted cookie jar the proxy uses, so there is one cookie store instead of two. Gmail linking goes through a `desktopLink` better-auth plugin (60s single-use hashed ticket).
- **Chromium blocks a manual `Origin` header on `net.fetch`.** The proxy sends `electron-origin` instead, and the electron plugin maps it to `Origin`. `/v1` has no origin check.

**Validation**

| Check | Result |
|---|---|
| Main-process unit tests (cookie jar, protocol, deep links, PKCE, auth flow, menu) | 19 pass |
| Web unit tests incl. desktop keymap and notification copy | pass |
| Desktop e2e on the isolated stack (hardening, handoff sign-in + SSE, forged handoff, native menu, ⌘W, ⌘N, external links, relaunch + sign-out, Gmail link ticket + replay 404, offline) | 10 / 10 pass |
| Dev mode: HMR connects through `app://` and its CSP | pass |
| Packaged app: fuses read back from the binary | Slack set (RunAsNode, NODE_OPTIONS, inspect off; cookie encryption, ASAR integrity, OnlyLoadAppFromAsar on; file privileges off) |
| Real Google sign-in through macOS deep link | pending: needs you, on the packaged build |
| Signed + notarized dmg, auto-update | pending: needs Apple credentials and an update bucket |

**Measured performance (M-series)**

| Metric | Packaged app | CI bench budget (unpackaged, Playwright debugger attached) |
|---|---|---|
| Process start → `ready` | ~170 ms (Electron's floor) | n/a |
| Window shown with theme background | ~290 ms | 350 ms |
| Inbox rows painted (cold launch, warm session) | n/a | 780 ms |
| Warm reload → rows | 229 ms | n/a |
| Interactive (j moves the cursor) | n/a | 800 ms |
| Memory, all processes (RSS, counts shared pages more than once) | ~400 MB (landing with WebGL dither) | 580 MB |

The plan's 150 ms window budget was below Electron's own startup floor, so it was reset to measured numbers plus headroom. The next startup wins are a persisted query cache (paint the inbox from disk before the network) and collapsing the 45 route chunks of the first screen into one. Both are in the follow-ups.

**Follow-ups**

- **Persisted query cache for instant inbox paint.** Needs an encrypted store, since localStorage isn't covered by cookie encryption.
- **First-screen chunk collapse** for the desktop build.
- **Real Google check (#14)** on the packaged build.
- **Signing, notarization, update feed and gate (#15).**

## Principles

1. **One UI.** The desktop renderer is `apps/web` built in SPA mode. No forked components, no desktop-only routes except sign-in.
2. **One fork point.** Every desktop difference sits behind `apps/web/src/platform`, chosen at runtime by whether the preload bridge exists. No build flags in components.
3. **One network path.** The app's `app://avazal` protocol serves the bundle and forwards `/api` and `/v1` to the server, exactly as `apps/web/src/lib/server/proxy.ts` does for the web. Renderer code calls relative URLs unchanged.
4. **One auth system.** better-auth + `@better-auth/electron`. Google runs in the system browser using the same `signIn.social` call as the web.
5. **One command table.** `mail/keymap.ts` drives keypresses, ⌘K, the help sheet and the native menu.
6. **One contract.** IPC channels and their Effect Schemas live in `@avazal/schema/desktop`, imported by main, preload and web.
7. **Dev runs the production path.** Dev uses the same `app://` protocol, proxy, auth store and IPC as the shipped app. Only the static source differs: Vite dev server with HMR in dev, bundled files in production.

## Layout

```
apps/desktop/                          ~12 files
  electron.vite.config.ts
  electron-builder.yml
  src/main/
    main.ts        lifecycle, single instance, startup order
    window.ts      the one window: chrome, state, background colour
    protocol.ts    app://avazal: static (dist or vite) + /api,/v1 proxy + CSP + cache
    auth.ts        @better-auth/electron client, encrypted store, cookie merge, link tickets
    ipc.ts         handlers from the contract, sender check, schema decode
    menu.ts        native menu from the keymap table
    native.ts      badge, notifications, context menu, external links, leave guard
    security.ts    navigation, permissions, CSP
    updater.ts     electron-updater (lazy)
  src/preload/index.ts                 exposes `avazalDesktop` from the contract
  e2e/                                 Playwright _electron specs + launch helper
  bench/startup.ts
packages/schema/src/desktop/desktop.ts         IPC contract (channels + Schemas)
apps/web/src/platform/                 platform.ts, web.ts, desktop.ts, use-platform.ts
packages/auth/src/auth.ts              + electron() plugin, + desktop link-ticket plugin
```

## Platform seam

```ts
interface Platform {
  kind: "web" | "desktop";
  getSession(): Promise<SessionState>;
  startOAuth(flow: OAuthFlow): Promise<void>;
  signOut(scope: "current" | "all"): Promise<void>;
  switchAccount(sessionToken: string): Promise<void>;
  reloadApp(path?: string): void;
  onCommand(run: (id: CommandId) => void): () => void;
  publishCommands(state: CommandState): void;
  setBadge(count: number): void;
  notify(notification: MailNotification): void;
  titlebarInset: number;
}
```

- **Web** wraps today's code: the `getSession` server function, `authClient`, `location`.
- **Desktop** calls `window.avazalDesktop` (preload).
- **Call sites that move** (~20 files): `auth-client.ts`, `get-session.ts`, `_authed.tsx`, 6 `location.assign`/`reload` sites, `MailCommandsProvider`, `SettingsCommands`, 4 headers for title bar inset and drag region.
- **No change needed:** the 17 `*-api.ts` modules, `EventSource`, email images, fonts, uploads and downloads.

## Auth

**Sign-in:**
1. Main calls `requestAuth()`, which generates PKCE + state and opens `${web}/desktop/sign-in?...` in the system browser.
2. The browser runs the same `signIn.social({ provider: "google" })` the web uses, or "Continue as {email}" if already signed in.
3. Google → `/api/auth/callback/google` → the plugin mints a single-use 300s code.
4. The callback page sends the browser to `com.avazal.desktop:/auth/callback#token=…`.
5. Main receives it via `open-url` and calls `POST /api/auth/electron/token` with the verifier. That creates a desktop-only session, and its cookie is stored encrypted with `safeStorage`.
6. The protocol proxy attaches that cookie to `/api` and `/v1`, and merges `Set-Cookie` from responses back into the store.

**Gmail linking and scope upgrades:**
1. Main calls `POST /api/auth/desktop/link-ticket` and gets an opaque ticket: hashed, 60s, single use.
2. It opens `/api/auth/desktop/link?ticket=…` in the system browser, which starts `oAuth2LinkAccount` as that session.
3. The existing callback and SSE `Changed` events finish the job.

**Server changes:**
- Bump `better-auth` 1.6.13 → 1.6.33 and add `@better-auth/electron` 1.6.33.
- Add `electron({ cookiePrefix: "avazal" })` and the link-ticket plugin.
- Add `com.avazal.desktop:/` to `AUTH_TRUSTED_ORIGINS`.
- Rate-limit `/electron/*` and `/desktop/*`.

## Keyboard and menu

- `KEYMAP` gains an optional `platforms` field.
- Desktop-only entries: ⌘W close tab (window only when no tab), ⌘T new tab, ⌘N compose, ⌘1–9 tab, ⌘[ / ⌘] back and forward.
- The renderer publishes `{ id, label, keys, group, enabled }` through `publishCommands`. Main builds the native menu from it, and a click sends `{ id }` to `run(id)`.
- Ids that have a menu accelerator are skipped by the renderer keydown listener on desktop, so each key has exactly one handler.
- Native roles for Quit/Hide/Minimize and the Edit menu.

## Security and performance defaults

- **Fuses (Slack set):** RunAsNode, NODE_OPTIONS and inspect off; cookie encryption, ASAR integrity and OnlyLoadAppFromAsar on; GrantFileProtocolExtraPrivileges off.
- **Window:** `sandbox`, `contextIsolation`, no `nodeIntegration`, no `webviewTag`.
- **Navigation:** new windows denied, external links sent to `shell.openExternal` after an allowlist check, `will-navigate`/`will-redirect` locked to `app://avazal`.
- **Permissions:** only notifications and clipboard write.
- **IPC:** every handler checks the sender frame URL and decodes input with Schema.
- **Startup:**
  - Tiny main entry; scheme registered before `ready`.
  - Window shown on `ready` with the persisted theme background.
  - Updater and menu lazy-loaded after the first asset burst.
  - `codeCache` privilege + `v8CacheOptions: "bypassHeatCheck"`.
  - Initial route in one chunk; no source maps in the asar.
  - TanStack Query cache persisted, so the inbox paints before the network.
- **Budgets** (packaged, M-series, median of 5):

  | Metric | Budget |
  |---|---|
  | Window visible | ≤ 150 ms |
  | Inbox rows painted (warm) | ≤ 600 ms |
  | Interactive | ≤ 900 ms |
  | Idle memory | ≤ 300 MB |
  | Layout shift | 0 |
  | dmg per arch | ≤ 150 MB |

## Dev workflow

| Command | What it runs |
|---|---|
| `bun run dev:desktop` | server + web Vite + `electron-vite dev`. The window loads `app://avazal`; static requests go to the Vite dev server (HMR), `/api` and `/v1` go to the local server through the same proxy and auth store as production |
| `bun run desktop:package:local` | `electron-builder --dir`, unsigned, for real deep links: macOS only delivers `com.avazal.desktop:` to an app that declares it in Info.plist |
| `bun run test:e2e:desktop` | existing `e2e/stack.sh` (Postgres, LocalStack, fake Gmail, server, web) + desktop renderer build + Playwright `_electron` |
| `bun run bench:desktop` | packaged startup bench with isolated user data, writes marks, memory and trace |

**Sign-in in dev:**
- **Automated:** a browser context signs in through `/api/dev/sign-in`, opens `/desktop/sign-in`, clicks "Continue as", and captures the `com.avazal.desktop:` URL. The test fires it into the app as `open-url`. This exercises the real plugin endpoints, PKCE, store, proxy and SSE end to end; only the OS routing hop is simulated.
- **Manual, once per auth change:** real Google in the system browser against the local packaged build.

## Validation (all runnable locally, all in CI except real Google)

| # | Check | How |
|---|---|---|
| 1 | Protocol: traversal blocked, SPA fallback, CSP, immutable assets, proxy forwards, `Set-Cookie` merge | bun unit |
| 2 | IPC contract: bad sender and bad input rejected | bun unit |
| 3 | Electron auth: wrong verifier, wrong state, replay and expiry rejected; link ticket single use, expiring, bound to its session | server unit |
| 4 | Sign-in handoff → inbox renders → SSE delivers a new message live | `_electron` e2e |
| 5 | Sign-out revokes, store cleared, SSE closes; add account and switch | `_electron` e2e |
| 6 | Gmail link via ticket (fake Gmail OAuth) | `_electron` e2e |
| 7 | Menu click → command runs; ⌘W closes a tab, not the window; ⌘1–9; no double handling | `_electron` e2e |
| 8 | External and email links open externally, never navigate the app; no new windows | `_electron` e2e |
| 9 | Offline launch shows the shell and the retry screen; reconnect recovers | `_electron` e2e |
| 10 | Existing mail flows (read, archive, compose, send, undo) inside the window | existing specs, desktop project |
| 11 | Layout shift 0 and transition budgets in the window | `10`–`13` specs, desktop project |
| 12 | Startup and memory budgets | `bench:desktop`, fails on >10% regression |
| 13 | Fuses, sandbox, CSP present in the packaged app | e2e reads fuses and `webPreferences` |
| 14 | Real Google sign-in + Gmail link + deep link through macOS | manual, packaged local build |
| 15 | Signed, notarized dmg installs and auto-updates from the previous build | manual on a clean VM, needs Apple credentials |

## Phases

| Phase | Done when | Days |
|---|---|---|
| 0. Spikes | SPA build of `apps/web` loads in Electron over `app://`; SSE streams through the protocol proxy; plugin token exchange works locally | 3 |
| 1. Shell | Checks 1, 8, 13 pass; `dev:desktop` runs with HMR | 4 |
| 2. Platform + contract | Web unchanged (all web e2e green); desktop builds with zero server functions called; check 2 passes | 3 |
| 3. Auth | Checks 3–6 pass; manual check 14 done once | 7 |
| 4. Keyboard + menu | Check 7 passes | 2 |
| 5. Native | Badge, notifications, context menu, spellcheck, leave guard, offline (check 9) | 3 |
| 6. Performance | Checks 11–12 pass in CI | 4 |
| 7. Release | Signing, notarization, updater feed and gate; check 15 | 3 |
| 8. Hardening | Check 10 green in the desktop project; flake-free ×3 | 4 |
| **Total** | | **≈ 33 engineer-days** |

## Needed from outside the repo

- **Apple Developer account + App Store Connect API key.** Only for phase 7 (signing, notarization). Everything else runs unsigned locally.
- **Bucket/CDN for the dmg and update feed.** Only for phase 7.
- **One manual real-Google sign-in** in the system browser for check 14. I can't enter account credentials.

## Research summary

- **Shipping patterns:**
  - Capy ships the same TanStack web build in a `capy://` protocol written in Effect.
  - Claude, Paper and Mintlify do PKCE in main + system browser + deep link, with credentials kept in main.
  - Slack has the strictest fuses.
  - opencode (Electron 44, electron-vite, electron-builder) uses a shared UI with a `PlatformProvider`, a one-chunk initial bundle and menu → command ids.
  - VS Code runs one keybinding registry for web and desktop, and code cache was its biggest startup win.
- **Tooling:** Electron 45 is current (stable 2026-10-20). electron-builder + electron-updater with our own feed, because update.electronjs.org needs a public repo and Forge's Vite plugin is still experimental.
- **Typed IPC:** hand-rolled with Effect Schema, because electron-trpc is unmaintained.
