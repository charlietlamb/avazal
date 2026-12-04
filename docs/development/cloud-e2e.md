# Cloud end-to-end validation

End-to-end checks run from cloud agent sessions (Claude Code on the web, Cursor cloud agents, Codex cloud, Devin) or locally. Cloud QA does not need Charlie's Mac or Claude in Chrome; the isolated macOS tier uses a separate Devbox.

## Tiers

| Tier | What | Command | Where | Secrets | Network |
| - | - | - | - | - | - |
| T0 local checks | Lint, types, unused code, unit tests | See [pre-commit sequence](../../AGENTS.md) | Local or agent workspace | None | Registry only |
| T1 hermetic | Web specs, Electron specs, integration tests on local Postgres and an AWS fake | `bun run test:e2e`, `bun run test:e2e:desktop`, `bun run test:integration` | Any Linux or macOS box | None | Local services; web and Electron stacks preload the offline guard by default |
| T2 contract | Provider schema checks and live comparisons for Gmail, Calendar, Slack, and Linear | `bun run test:contract` | Approved workspace with provider egress | `dev/e2e` for live comparisons | Google OAuth and APIs, Slack, Linear |
| T3 real Slack | Avazal QA against `avazal.slack.com` | `bun run test:slack-session`, then `bun run test:real-slack` | Isolated test session | `dev/e2e` | Slack |
| T4 macOS | Visible Electron on a Namespace macOS Devbox | `node scripts/e2e/mac.ts [specs]` | Any box with Node 22.18+ and a Namespace login | `dev/e2e` for federation | Google OAuth and Namespace APIs |

Prefer the smallest spec set that exercises the change. The full, single-worker web suite historically took about 40 minutes locally and longer on cloud VMs.

## Starting a session

1. From the repo root, run `bash scripts/cloud/setup.sh` if the environment has not already done so. [Setup](../../scripts/cloud/setup.sh) is idempotent and secret-free. It installs the pinned Bun, uv, Playwright Chromium and workspace dependencies, and prefetches moto/waitress. Full setup also installs `nsc` if missing. It provisions Postgres and, in full setup on supported Linux images, xvfb and Chromium/Electron system libraries. On a Mac without Postgres 15 or later, it installs Postgres 17 with Homebrew. Check `pg_ctl --version` and `psql --version`; if either is missing or older than 15, prepend the installed Postgres `bin` directory (for example, `export PATH="$(brew --prefix postgresql@17)/bin:$PATH"`). On apt-based Linux, setup (including `--web`) attempts to stop and disable the system PostgreSQL service; use an isolated machine, not a host that relies on it. After setup, run `export PATH="$HOME/.bun/bin:$HOME/.local/bin:$PATH"` to pick up tools installed into your home directory.

   Check `node --version` before running the stack. The locked Vite and electron-vite accept `^20.19.0 || >=22.12.0`, but Nitro requires `>=22.22.0`. Choose a supported Node LTS on `PATH` that meets the stricter minimum for web E2E and desktop E2E that starts the web stack. Setup leaves existing Node 20+ alone and installs Node 22.21.1 if Node is missing or older than 20; neither behavior guarantees the required version. This is separate from the [macOS launcher minimum](#namespace-without-a-browser-login).
2. For live checks, run the [session bootstrap](../../scripts/cloud/session.sh) (`bash scripts/cloud/session.sh`). Set `INFISICAL_E2E_PROJECT_ID` and one of: `INFISICAL_E2E_PROXY_AUTH=1` (approved network proxy injects the token), `INFISICAL_E2E_TOKEN`, or both `INFISICAL_E2E_CLIENT_ID` and `INFISICAL_E2E_CLIENT_SECRET`. Allow HTTPS egress to `app.infisical.com` (or the host in `INFISICAL_API_URL`). The [secrets writer](../../scripts/cloud/secrets.ts) requests mode `600` when creating the ignored `.e2e/e2e.env`; it does not repair permissions on an existing file. If the required auth configuration is absent, it neither fetches nor writes secrets. The session script can still attempt Namespace login through Google federation from a pre-existing nonempty file, so neither file presence nor a successful login proves that Infisical was refreshed. A federation error after the file is written blocks the macOS tier, not contract checks with their own credentials. Hermetic checks need neither step's credentials.

Provider wiring (select repository `charlietlamb/avazal` explicitly for cloud sessions; a local checkout path is not a cloud repository and cannot fix “No GitHub remote configured”):

- Claude Code cloud: when launching through an agent tool with cloud session fields, pass `target: "cloud"`, `environment: "avazal-e2e"`, and `repository: "charlietlamb/avazal"`. `cwd` does not select a cloud checkout. Otherwise, follow [the browser steps below](#claude-code-on-the-web).
- Cursor: [environment setup](../../.cursor/environment.json) runs both scripts; supply approved secrets in the Cursor dashboard. The historical baseline below did not verify the Cursor setup.
- Codex Cloud: use the setup script. If secrets are removed before the agent phase, only T0 and T1 are available.
- Devin: configure the blueprint to run setup, then session bootstrap for live tiers. Set the project ID and an approved token or identity as Devin secrets.
- Agent browsing: [MCP config](../../.mcp.json) provides Playwright MCP and chrome-devtools-mcp on a local headless, isolated Chrome. Use [managed Preview](#on-demand-hoplite-preview) on Hoplite, or `bun run stack` outside managed Preview to start the hermetic stack and print its URLs.

### Claude Code on the web

1. Open [claude.ai/code](https://claude.ai/code). In the task composer, select the **avazal-e2e** cloud environment and the `charlietlamb/avazal` repository. If needed, choose a non-default branch after selecting the repository. Do this before sending the first message. If the private repo is missing, check [Claude's GitHub App access](https://code.claude.com/docs/en/web-quickstart); a local checkout path cannot select the repo.
2. To configure an approved environment, choose **New environment** at the bottom of the selector or hover over the existing cloud environment and open its settings icon (**More** under **Cloud** if needed). In [environment settings](https://code.claude.com/docs/en/cloud-environments), allow setup downloads and the selected tier's provider hosts under **Network access**. The verified `avazal-e2e` setup used **Full** access; with **Limited**, keep **Allow package managers** checked and put any additional hosts in **Allowed domains**, one per line. Select **Add environment** or **Save changes**. No provider credentials are needed for T0 or T1.
3. [SessionStart](../../.claude/settings.json) runs `setup.sh` and then `session.sh` when `CLAUDE_CODE_REMOTE=true`. The optional environment **Setup script** runs before Claude starts and is for dependency provisioning only; run repo scripts from the checkout, not an assumed working directory. Claude does not set the environment's session variables or inject network secrets into setup-script requests. For proxy auth, set `INFISICAL_E2E_PROJECT_ID` and `INFISICAL_E2E_PROXY_AUTH=1` under **Environment variables**. Under **Network secrets → Add secret**, use the Infisical API host (normally `app.infisical.com`) and configure a bearer secret with header name `Authorization` and prefix `Bearer`. Keep the approved token out of the setup script and prompt. If using an approved Universal Auth identity, use the variables above instead of enabling proxy mode. A `401` after a proxy-auth setup can mean the injected bearer expired; check the approved network secret without printing it. Changing **Setup script** does not rerun it in an existing VM; start a fresh session or run the bootstrap in the current checkout.

## Hermetic stack

`apps/web/e2e/stack.sh` does not need Docker. Pass spec names or Playwright options directly, for example `bun run test:e2e specs/03-comparison.spec.ts --reporter=line`. For manual QA outside managed Preview, `bun run stack` prints the web, server, and Gmail control URLs and keeps the seeded stack running until stopped.

Use the default dev web mode for specs or manual checks that sign in through **Use test org**. `E2E_WEB_MODE=production` omits that button. For the separate demo recorder, follow the [dev-mode demo setup](../demo/README.md#using-it).

- [Services](../../scripts/e2e/services.sh) use explicit `E2E_ADMIN_URL` and `LOCALSTACK_URL` first, then reuse reachable local Postgres on 5433 and LocalStack on 4566, otherwise start a private Postgres (`initdb` in a temp directory, free port, `fsync=off`, `max_connections=300`) and moto. For parallel runs, unset both overrides and set `E2E_SERVICES=private` so each run owns its services and does not consume another run's database connections or trip its leak check. Use separate worktrees for parallel Playwright runs to avoid collisions in auth state, build outputs, and test artifacts. Don't start Compose from a worktree or point the harness at the `avazal` development database. The stack migrates and seeds a throwaway database, starts Gmail/Calendar/AI and Autumn fakes (plus Slack or GitHub when their ports are set), then starts the API and web app. Without Preview auth, web specs sign in through **Use test org**.
- moto runs under waitress (`scripts/e2e/moto-server.py`). Werkzeug, moto's default server, closes every connection, and Bun's HTTP client then hangs on the next request after an error response.
- `packages/testing/scripts/aws-resources.ts` creates queues with dead-letter queues, the attachments bucket and the KMS alias through the AWS SDK, and prints the queue URLs. Provisioning needs neither the `aws` CLI nor a hardcoded LocalStack account id. Install the AWS CLI separately for specs that enqueue or inspect jobs directly, such as the [Calendar spec](../../apps/web/e2e/specs/17-calendar.spec.ts), and for the [manual fake sync sweep](../demo/feature-map.md#gmail-and-calendar-fake-walkthrough). Cloud setup does not install it.
- Ports are picked free unless overridden, for example by `E2E_SERVER_PORT` and `E2E_WEB_PORT`. To inspect a test database after exit, use a retained local Postgres service and run, for example, `E2E_KEEP_DB=1 E2E_RUN=e2e_inspect bun run test:e2e specs/03-comparison.spec.ts`. The database defaults to the run name; keeping it skips both the initial drop and exit cleanup, so start with a unique name and remove only that test database when finished. It does not retain AWS resources or the private Postgres instance.
- Set `E2E_LOG_DIR` to a different directory for each web or desktop run to retain migration, seed, server, web, and fake logs. The exit trap copies them at teardown (and tails the logs on failure), so a force-killed stack may not copy them. Inspect logs and traces for secrets and private content before sharing. If the desktop build runs out of memory, check `NODE_OPTIONS`: the [desktop runner](../../apps/desktop/e2e/run.sh) adds `--max-old-space-size=8192` for the build unless the flag is already set.
- The [stack environment](../../scripts/e2e/stack-env.sh) preloads the [offline guard](../../scripts/e2e/offline-guard.mjs) into the server, fakes and web when `E2E_OFFLINE=1` (the default). It blocks non-loopback `fetch` and sockets by default and logs `offline guard blocked <how> to <host>`. Fix the provider wiring to use a fake rather than disabling the guard for a hermetic run. The real-Slack runner sets `E2E_OFFLINE=0` for its separate live tier.
- Electron on Linux normally runs under `xvfb-run` (headless fallback if xvfb is missing); the virtual display is private. On Charlie's Mac leave `E2E_DESKTOP_VISIBLE` unset and don't restart the installed app; use the isolated macOS tier for native visible verification. `@macos` specs are skipped off macOS by default.
- The [integration runner](../../scripts/e2e/integration.sh) runs each group in its own process and [checks for leaked test databases, queues, and S3 buckets](../../packages/testing/src/check-leaks.ts). It uses local test services but does not launch the web stack's offline guard. For parallel integration runs, unset `E2E_ADMIN_URL` and `LOCALSTACK_URL` and use `E2E_SERVICES=private bun run test:integration [group]`; the leak check otherwise sees resources from other runs on the same shared endpoints. To narrow it, pass a group such as `apps/server` or `packages/chat`, not a filename. An unmatched group can succeed without running any tests; check the reported group and test output. [Quarantined files](../../scripts/e2e/quarantine.txt) are excluded; `bun run test:quarantine` runs only them and reports failures without making them a failing exit status. Remove an entry when its test is fixed.
- Web E2E uses [its own quarantine list](../../apps/web/e2e/quarantine.txt). The [Playwright filter](../../apps/web/e2e/tags.ts) excludes `@quarantine` and `@real-slack` by default. `E2E_QUARANTINE=only` selects tagged and listed quarantines; use the [real-Slack runner](#real-slack-tier), not just `E2E_REAL_SLACK=1`, for live setup. In normal mode with `CI` set, specs get one retry and flaky ones fail; quarantine-only mode gets two retries and does not fail for flaky results. Remove a quarantine entry once the spec is fixed.

### Mail rendering baselines

The [mail comparison spec](../../apps/web/e2e/specs/03-comparison.spec.ts) renders the [mail corpus](../../apps/web/e2e/corpus.ts) seeded from `apps/server/src/dev/seed/cases/rendering-*.ts`. It checks visible lines measured from rendered layout, not `innerText`, against [text goldens](../../apps/web/e2e/golden). The [visual spec](../../apps/web/e2e/specs/05-visual.spec.ts) uses macOS light and dark [screenshots](../../apps/web/e2e/visual), is quarantined, and requires `E2E_VISUAL=1` off macOS. Other platforms get separate `-{platform}` filenames; a Linux run does not verify the checked-in macOS screenshots. Select it with `E2E_QUARANTINE=only bun run test:e2e specs/05-visual.spec.ts`. Refresh the macOS baselines on macOS with `--update-snapshots` only for intended rendering changes; review the golden and screenshot diffs before committing.

### Layout and performance

For the zero-shift, held-response skeleton, and frame-by-frame transition specs, follow the [page-performance skill](../../.agents/skills/page-performance/SKILL.md#hunting-layout-shifts). The [performance budgets](../../apps/web/e2e/specs/13-perf-budgets.spec.ts) use medians, machine calibration, and 1.5× headroom on Vite dev baselines for warm tab switches and prefetched thread opens. The measured dev baselines were 23 and 34 ms versus 8 and 14 ms on production builds; those are historical reference points, not production targets. For real load times, use that skill's production-build benchmark.

## Provider contracts

`bun run test:contract` requires `.e2e/e2e.env` then runs [the contract package](../../packages/contract/package.json). Fake schema tests decode responses with the same schemas as the app; the live tests compare Gmail/Calendar (`oauth2.googleapis.com`, `www.googleapis.com`), Slack (`slack.com`), and Linear (`api.linear.app`) against the fakes. A Gmail message in the real test mailbox can be multipart without indicating a fake schema mismatch. No-secret checks are available with `bun run --cwd packages/contract test`, which excludes `*.contract.test.ts`. Even with a secret file, missing per-provider keys skip individual live assertions. Read the named test results rather than treating an overall pass or a captured Slack fixture test as live proof.

## Secrets

Infisical project `avazal`, environment `dev`, folder `/e2e`. Machine identity `avazal-e2e-cloud` uses Universal Auth (1 hour access tokens, 90 day client secret) with the Viewer role. The free plan has no per-environment roles, so this identity can also read `staging` and `prod`; give its credentials only to environments you would trust with them, or upgrade to scope it to `dev`.

| Key | Purpose |
| - | - |
| `GOOGLE_TEST_CLIENT_ID`, `GOOGLE_TEST_CLIENT_SECRET`, `GMAIL_TEST_REFRESH_TOKEN` | Parity Tester's mailbox, read-only Gmail and Calendar |
| `GCP_SA_KEY_JSON`, `NSC_TENANT_ID`, `NSC_DEVBOX` | Namespace federation and the macOS Devbox |
| `SLACK_JIMBOB_TOKEN`, optional `SLACK_PARITY_CHANNEL` | Slack API comparison and real-Slack message exchange in the test channel |
| `SLACK_LISTS_TOKEN`, `SLACK_LISTS_FILE`; `LINEAR_CONTRACT_API_KEY` | Live Slack Lists and Linear comparisons |
| `SLACK_DEV_APP_CLIENT_ID`, `SLACK_DEV_APP_CLIENT_SECRET`, `SLACK_PARITY_STATE`, optional `SLACK_JIMBOB_STATE` | Real-Slack OAuth and saved browser sessions, not fake provider setup |
| `AWS_READONLY_ACCESS_KEY_ID`, `AWS_READONLY_SECRET_ACCESS_KEY`, `AWS_READONLY_REGION` | [Read-only production diagnosis](../runbooks/deploy-server.md#read-only-production-diagnosis), not hermetic tests |

`scripts/cloud/secrets.ts` writes them to `.e2e/e2e.env`; `scripts/e2e/with-secrets.sh e2e -- <command>` loads them. To check for a key in the file, use `grep -q '^KEY_NAME=' .e2e/e2e.env` with the exact name. Never print matching lines or values; they can span lines. Another path goes to a file named after it: `INFISICAL_E2E_PATH=/ai bun scripts/cloud/secrets.ts` writes `TYPESAFE_API_KEY` and `JEV_MODEL` to `.e2e/ai.env` for the model evals (`scripts/e2e/with-secrets.sh ai -- bun run --cwd packages/ai eval --suite ambient`). The Gmail refresh token was issued by the `avazal-e2e` Google Cloud project, whose OAuth app is published to production without verification, so tokens do not expire after seven days. Slack sends Jim Bob's codes to the same inbox through plus addressing.

## Namespace without a browser login

Revocable tokens (`nsc token create`, `nsrt_…`) can list and start Devboxes but are rejected by the Devbox gateway that carries exec, files and screen, whatever their grants. The gateway accepts only signed tenant JWTs. The working path is OIDC federation:

1. Service account `namespace-e2e@avazal-e2e.iam.gserviceaccount.com`; its key is `GCP_SA_KEY_JSON`.
2. Namespace trust relationship `tr_10ja8gdf2tvt4`: issuer `https://accounts.google.com`, subject `115287231807452871310`, audience `federation.namespaceapis.com`, grants `devbox:*`, `devbox/image:fetch,list,wire`, `instance:get,ssh,exec,dial_host,wait,resume` and `ingress:access`. Without the instance and ingress grants the gateway returns 403.
3. `scripts/e2e/namespace-login.ts` signs a Google ID token for that audience and runs `nsc auth exchange-oidc-token` (default 6 hours, 24 hours maximum).
4. Run `node scripts/e2e/mac.ts [specs]` under Node 22.18 or newer with native TypeScript support, not Bun (the SDK's WebSocket gateway fails under Bun). That minimum is for the launcher only; a Devbox building the web stack must also meet [Nitro’s requirement](#starting-a-session). The [runner](../../scripts/e2e/mac.ts) bundles committed `HEAD` only (not working-tree edits), defaults to `--grep @macos` even when spec files are supplied (pass `--grep=""` to include untagged specs), runs `scripts/cloud/setup.sh` and the selected specs on the Devbox, saves a desktop screenshot and downloads `test-results` to `apps/desktop/e2e/test-results/mac`. Capture and download failures do not fail the run, and the output directory can contain old results. Use a fresh `--out` directory for each run and inspect the new artifacts before claiming visual proof. Migrations need Postgres 15 or later (`UNIQUE NULLS NOT DISTINCT`), so `setup.sh` installs `postgresql@17` on a Mac that only has an older one, and `mac.ts` puts it first on the Devbox `PATH`.

Devboxes are private unless created with workspace access. The workspace allows one Devbox per user; the federated identity created `avazal-e2e-mac` with workspace access so both agents and Charlie can use it. Never stop or delete it or pass `--stop` when it is selected (the default unless `NSC_DEVBOX` or `--devbox` overrides it). If the override lives in `.e2e/e2e.env`, load it with `bash scripts/e2e/with-secrets.sh e2e -- node scripts/e2e/mac.ts`; bootstrap logs in but does not export the file into your shell. Normal teardown removes only this run's files; `--stop` stops the entire box. Use the SDK or `nsc`, not the `devbox` CLI, which ignores the token file. For an expired login, rerun `bash scripts/cloud/session.sh`. If the gateway drops long silent streams with `Premature close`, use the runner's pattern: run work under `nohup`, poll an exit file with short commands that print output, then fetch the log tail.

## Real-Slack tier

Run `bun run test:slack-session` first (`bun run test:slack-session SLACK_JIMBOB_STATE` checks Jim Bob's typing session separately). For the OAuth and message round trip, run `bun run test:real-slack 20-real-slack.spec.ts`; without a filename the [runner](../../apps/desktop/e2e/real-slack/run.sh) selects all `@real-slack` specs. It starts a test stack on `http://localhost:3015` for the Avazal Dev app's registered callback at `/api/auth/oauth2/callback/slack`; keep 3015 free. It reuses Parity Tester's saved cookies, user agent, and web client token instead of signing in during the run.

The [round-trip spec](../../apps/desktop/e2e/specs/20-real-slack.spec.ts) loads the session into Electron, authorizes the workspace in the test browser, switches the owner connection from selected channels to all channels, and waits for `#parity` to sync. Jim Bob posts via the API; Avazal replies from its composer and the test reads the reply back via the API, then attempts to delete both messages. The spec also checks the channel canvas and, with Jim Bob's session, typing in both directions. Use only the `avazal.slack.com` test workspace and the Parity Tester and Jim Bob accounts listed in the capture script below.

If the session expired, a person uses an interactive Mac session to run [capture](../../apps/desktop/e2e/real-slack/capture.ts) with `bun apps/desktop/e2e/real-slack/capture.ts parity` and signs in as the test user by email code, not Google sign-in. The script verifies the account email and discards captures for any other user. On a verified capture, store `.e2e/slack-parity-state.json` in Infisical `dev` → `/e2e` as `SLACK_PARITY_STATE`, then delete the local file. For typing, repeat with `jimbob` and store `.e2e/slack-jimbob-state.json` as `SLACK_JIMBOB_STATE`. The message token alone does not cover typing; without a second session the spec annotates that step as skipped. Delete any state file left by a failed capture. Never print or attach the state or use a real user's session. If Slack presents a sign-in challenge, stop the run and leave sign-in to a person.

## Risks

- Slack may challenge or revoke sessions used from data-center IPs. Keep T3 runs rare and small, and never retry through a challenge.
- xoxc tokens are not a supported Slack API token type; T3 only repeats what the product does, on test accounts.
- moto differs from AWS in corners. LocalStack stays usable through `LOCALSTACK_URL`. LocalStack images after 2026.03 need an auth token; 4.9 does not.
- The service account key is long-lived. Rotate it with `gcloud iam service-accounts keys create` and delete the old key. A cloud OIDC issuer can replace it where one exists.

## Verified baseline: 3 November 2026

- The web sign-in spec passed on a Mac with private Postgres 17 and moto, and in a bare Ubuntu 24.04 root container after fresh setup, without Docker. An empty `HOME` and only the three Infisical Universal Auth variables were enough to fetch secrets, federate to Namespace, and run visible Electron on a fresh Devbox with returned screenshots and traces.
- Devin verified bootstrap, secrets, federation, web (8), integration (18, no leaks), Gmail/Calendar/Slack contracts, and macOS (3); Linux Electron under xvfb had 43 passes and 2 failures. Claude Code cloud verified bootstrap, proxy auth, federation and contracts; the web suite ran at about two tests a minute. Cursor was not verified.
- The full private-services web run had 409 passes, 82 failures and 6 skips. The 33 failures across tab overflow, mail comparison and message types reproduced with Postgres 18.3, LocalStack 4.9 and the guard off, so switching the fake did not fix them. Linux Electron needed a macOS-only activation policy and a `127.0.0.1` preview bind for prerendering. Desktop handoff specs also needed to use the stack's `com.avazal.desktop.dev` scheme instead of the production scheme.
- When triaging [desktop navigation cancellation](../../apps/desktop/e2e/specs/15-navigation-cancellation.spec.ts), distinguish a stalled read that never started (seen on Linux) from one that started and did not abort. The original record preserves the [desktop failure breakdown and quarantine counts](https://github.com/charlietlamb/avazal/blob/9b790cda55d65b8f954ad59206d32c01e2ad978c/docs/development/cloud-e2e.md#known-failures-not-caused-by-this-work) and [real-Slack timing](https://github.com/charlietlamb/avazal/blob/9b790cda55d65b8f954ad59206d32c01e2ad978c/docs/development/cloud-e2e.md#real-slack-tier). Use current quarantine lists and fresh output for sign-off, not these historical results.

## Local follow-ups

If a live provider or isolated macOS tier is blocked, run the relevant fake-backed checks and say exactly what remains unproved. Use [Local follow-ups](../../CLAUDE.md#local-follow-ups) for steps that need an authorized local session, including [API release checks](../runbooks/deploy-server.md#landing-a-verified-change). If Paper is unavailable but the design is settled, apply the [design system's fallback](../../DESIGN.md#avazal-design-system) and list the missing boards. The local session can update the boards, spec and Paper index and publish the spec through the normal review route when authorized, without asking the user to relay the work.

## On-demand Hoplite preview

Preview's Slack fake uses ports 3091 and 3092 by default; the GitHub fake uses 3093. When startup reports an address conflict, check these ports as well as the web port. Choose non-overlapping `E2E_SLACK_PORT` and `E2E_GITHUB_PORT` values for a separate stack.

Open the thread's Preview panel to start a full-stack copy of its current checkout.
The committed `.hoplite/settings.json` runs `scripts/cloud/setup.sh --web` for
bootstrap and `bun run preview` for the managed server on port 3000. Project
script overrides take precedence; leave them unset to use the repository config.
The web-only bootstrap skips Electron, xvfb and Namespace tooling; the Hoplite
image supplies Chromium's system libraries.

The preview owns private Postgres and moto services, migrates and seeds a fresh
database, and starts the API, workers, web and fake Google, Slack, GitHub and
Autumn services. The offline guard stays enabled. Real-provider secrets and
Infisical login are not needed. Only the web port is declared for Preview;
do not publish database or fake-control ports.

Opening an HTML page automatically signs a fresh browser in as
`charlie@avazal.test` using the existing dev sign-in endpoint and a normal
HTTP-only session cookie. Valid sessions are preserved; expired sessions are
replaced. This is a Vite development-only plugin, explicitly enabled by
`AVAZAL_PREVIEW=true`, requiring `DEV_SANDBOX=true` and loopback HTTP backend
and auth origins. It is absent from production builds and does not change
production authentication. Preview also trusts the exact `http://localhost:<web-port>`
origin used by Hoplite's proxy; unrelated origins remain rejected. Use only
behind Hoplite's workspace access controls,
never as a public deployment. Open the preview in its own tab if the browser
blocks embedded third-party cookies.

The stack stays in the foreground under Hoplite's managed lifecycle. Stopping
and starting Preview resets its data; reloads and ordinary edits do not. Logs
are copied to `.e2e/preview/logs` during normal teardown. A hard stop can leave
that directory absent or stale; check the managed Preview's run output for the
current failure. This is an ephemeral feature environment, not persistent staging
or a real-provider webhook destination.

For automatic sign-in coverage, run:

```bash
AVAZAL_PREVIEW=true bun run test:e2e 00-preview-auth.spec.ts
```

Normal E2E runs do not enable preview auth, so explicit sign-in tests retain
their existing behaviour. For real Slack, contracts and macOS, use the
separate tiers above rather than disabling isolation in Preview.
