# Local desktop updates

Run `bun desktop:update` from the repository root. It builds the renderer and Electron code once, packages Avazal and Avazal Dev with a stable local signing identity, verifies both signatures, and installs them into `/Applications`. Each step is skipped when its inputs are unchanged, so a repeat run with no edits only hashes the tree. It preserves both applications' user-data directories. Quit and reopen running apps to use the update; the command does not interrupt your desktop or take focus. `bun desktop:update avazal` builds and installs only Avazal, skipping Avazal Dev and the local API.

## Following main

`bun main:watch install` adds a LaunchAgent that checks `origin/main` every five minutes. When it moves, the agent builds Avazal from its own checkout in `~/Library/Caches/Avazal/main-watch/checkout`, deploys the server to production after typechecking and testing the server and its packages (backing up what data-loss migrations drop into `~/Documents/avazal/local-backups`), and restarts Avazal in the background unless it is the frontmost app. While Avazal stays in front the restart waits, and a notification ("Update ready … Quit and reopen Avazal") says a new build is installed; quitting and reopening Avazal loads it. It deploys only when the server's runtime files (`node scripts/workspace-paths/list.mjs server`) differ between production and main, and only once main has been quiet for 15 minutes or a server change has waited an hour (`MAIN_WATCH_QUIET_SECONDS`, `MAIN_WATCH_MAX_WAIT_SECONDS`); `bun main:watch deploy` deploys main now regardless. A failed build or deploy is not retried until the next commit, or until `bun main:watch retry`. A build failure posts a macOS notification. A deploy failure, or production missing server changes on main for over two hours (`MAIN_WATCH_LAG_ALERT_SECONDS`), also publishes to the `avazal-server-alarms` SNS topic in us-east-2, which emails its subscribers. The topic comes from `infra/alarms.sh`; if it is missing or the AWS CLI cannot publish, the log says so and only the notification is sent. `bun main:watch status` shows the last tick, the commit each failure happened at, and the last failure with the step that failed. Its `status`, `run`, `retry`, `deploy`, `logs` and `uninstall` manage it; logs are in `~/Library/Logs/Avazal/main-watch.log`.

One-time setup: `bash apps/desktop/scripts/setup-local-signing.sh`. This creates a self-signed identity named `Avazal Local Development` in your default keychain, trusted for code signing only. The private key stays in Keychain; temporary exports are deleted. macOS may request authorization during setup and when the newly signed app first accesses its existing Keychain item. Choose Always Allow for Avazal when prompted. This self-signed identity stabilizes the designated code requirement, but does not prevent repeated Keychain prompts: macOS also checks a partition list, which identifies these builds by their changing code hash.

These builds are for this Mac, not notarized distribution. Release builds are signed with an Apple Developer ID and notarized; `apps/desktop/scripts/apple-signing.sh` loads the credentials. Local signing retains hardened runtime and grants Electron JIT and library loading entitlements. It skips online timestamps and individual signatures on non-executable fonts, images and locale packs; the enclosing bundle still seals these files in its resource signature. Native code is signed normally.

For stable Keychain approval across updates, install an Apple-issued signing identity. The updater automatically selects a single available Developer ID Application identity; set `CSC_NAME` explicitly if several are installed or when using an Apple Development identity. A transition from self-signing may still require one Keychain approval. Avazal talks to production (`https://api.avazal.com` and `https://www.avazal.com`); Avazal Dev talks to the stable local API at port 3008 and web app at port 3005. `AVAZAL_API_URL` and `AVAZAL_WEB_URL` override Avazal Dev's URLs; `AVAZAL_PROD_API_URL` and `AVAZAL_PROD_WEB_URL` override Avazal's.

The previous installed bundles are kept in `~/Library/Caches/Avazal/local-update-backup`. No login data is copied into that backup.

For immediate UI iteration, use the desktop development process with Vite HMR instead of rebuilding installed bundles after every CSS change. Use `bun desktop:update` for testing the packaged build.

## Testing a branch with production data

`bun desktop:branch <branch>` fetches the branch into a dedicated checkout under `~/Library/Caches/Avazal/branch-app/checkout`, builds it, and installs it as Avazal Dev pointed at production. Run `bun desktop:branch` without an argument to pull the same branch and rebuild. Run it from the main checkout; your own working tree is never touched.

When every change since the last branch build is in `apps/web`, `packages/ui` or `docs`, it rebuilds only the renderer, swaps it into the installed app and re-signs the bundle, skipping electron-builder. Anything else repackages the whole app. Either way Avazal Dev restarts in the background with its session kept. Set `AVAZAL_API_URL` and `AVAZAL_WEB_URL` to target another server. `bun desktop:update` puts Avazal Dev back on the local API.

The branch runs against the API that is currently deployed, so a branch with server changes needs those deployed, or a local server, first.

## Stable local API

`bun desktop:update` builds a self-contained API snapshot and runs it through the `com.avazal.local-api` LaunchAgent on loopback port 3008. Source edits cannot restart this process. The watched development API stays on port 3003. Avazal Dev uses 3008; source development continues to use 3003.

The installer validates a new bundle on port 3009 before replacing the service. An unchanged healthy bundle is reused. Run `bash apps/desktop/scripts/local-api.sh` to update the API independently. The service restarts after a crash and starts at login.

Configuration comes from the main checkout's local env files and Infisical profile `avazal`. Override `AVAZAL_LOCAL_ENV_DIR` or `AVAZAL_INFISICAL_PROFILE` when needed. Local config copies are mode 600 inside the private `~/Library/Caches/Avazal/local-api` directory. Secrets fetched from Infisical are injected at launch, never embedded in the bundle or plist. Logs are in that directory's `server.log`, `build.log`, and `preflight.log`.

This process serves API requests only: `WORKER_ENABLED=false` and `SLACK_SOCKET_MODE=false`. Keep the existing development worker running for mail/Slack sync and queued deliveries. Both processes use the same database and encryption configuration.

Check `curl -f http://127.0.0.1:3008/healthz/deep` for database and encryption health. To uninstall the service, run `launchctl bootout gui/$(id -u)/com.avazal.local-api` and remove `~/Library/LaunchAgents/com.avazal.local-api.plist`.

## Incremental updates

The updater keeps its build cache in `~/Library/Caches/Avazal/build`, keyed by content hashes of each step's tracked and untracked inputs:

- The renderer rebuilds only when `apps/web`, `packages`, the root `package.json` or `bun.lock` change. The React Compiler pass caches its output per file in `apps/web/node_modules/.cache/react-compiler`, so a rebuild after a small edit recompiles only the changed files.
- Avazal and Avazal Dev each get their own Electron main/preload build, in parallel, because their API and web URLs are embedded at build time. They rebuild only when desktop sources or the variant's URLs change.
- electron-builder runs only when packaging inputs change (`electron-builder.yml`, icons, entitlements, `after-pack.mjs`, `bun.lock`, the signing identity or Xcode). Its signed output is kept as a shell. Every update copies that shell, swaps in a new `app.asar` and renderer, rewrites the asar integrity hash and re-signs the outer bundle. The Electron frameworks and helpers keep electron-builder's signatures.
- The cached shell passes `codesign --verify --deep --strict` once when it is built. Each install then checks the outer seal with `codesign --verify --strict`, which covers the swapped `app.asar` and renderer; the nested code is an unchanged clone of the verified shell.
- Both apps are repacked, verified and installed concurrently.

Delete `~/Library/Caches/Avazal/build` to force a full rebuild. `bash apps/desktop/scripts/package-local.sh` still runs the full electron-builder package for one variant.

## Traces

Every run writes a Chrome trace to `~/Library/Caches/Avazal/traces` and prints each step's start and duration. Open the JSON in `https://ui.perfetto.dev`. Set `AVAZAL_TRACE` to choose the file.

`bash apps/desktop/bench/update-local.sh` benchmarks the updater on a Mac against a throwaway signing identity, `Applications` folder and cache: a cold build, a no-op, a web edit, a main-process edit, reverting both edits and another no-op. After the cold build and the main-process edit it checks that a modified `app.asar` or renderer file fails verification and times two launches of each installed app to its first window. Run it on the Devbox with `node scripts/e2e/mac.ts --command "bash apps/desktop/bench/update-local.sh" --results apps/desktop/bench/results`.
