# Local desktop updates

Avazal in `/Applications` is the published release, the same signed and notarized app users download. Install it with `bun desktop:install-release`: it downloads the DMG from `downloads.avazal.com`, checks it is notarized and signed by team `CDLJ22ULYQ`, and replaces Avazal. It refuses while Avazal is in front and reopens it in the background if it was running. The first switch away from a local build moves the old user data into `~/Library/Caches/Avazal/local-update-backup`, so sign in once. After that Avazal updates itself through the same feed and Update button as every user, so each `bun desktop:ship` reaches it the way it reaches them.

Every local build installs as Avazal Dev. Run `bun desktop:update` from the repository root to build it against the local API. It builds the renderer and Electron code, packages Avazal Dev with a stable local signing identity, verifies the signature, and installs it into `/Applications`. Each step is skipped when its inputs are unchanged, so a repeat run with no edits only hashes the tree. It keeps the app's user-data directory. Quit and reopen Avazal Dev to use the update; the command does not interrupt your desktop or take focus.

## Following main

`bun main:watch install` adds a LaunchAgent that checks `origin/main` every five minutes. When it moves, the agent builds Avazal Dev against production from its own checkout in `~/Library/Caches/Avazal/main-watch/checkout`, deploys the server to production after typecheck and unit tests (backing up what data-loss migrations drop into `~/Documents/avazal/local-backups`), and restarts Avazal Dev in the background if it is running and not the frontmost app. While Avazal Dev stays in front the restart waits, and a notification ("Update ready … Quit and reopen Avazal Dev") says a new build is installed. While `bun desktop:branch` has Avazal Dev on another branch, the agent leaves the app alone and only deploys; `bun desktop:branch main` follows main again. A `bun desktop:update` build against the local API is replaced at the next main push. It never touches Avazal, which updates only from published releases. Failures post a notification and wait for the next commit. `bun main:watch status`, `run`, `retry`, `logs` and `uninstall` manage it; logs are in `~/Library/Logs/Avazal/main-watch.log`.

One-time setup: `bash apps/desktop/scripts/setup-local-signing.sh`. This creates a self-signed identity named `Avazal Local Development` in your default keychain, trusted for code signing only. The private key stays in Keychain; temporary exports are deleted. macOS may request authorization during setup and when the newly signed app first accesses its existing Keychain item. Choose Always Allow for Avazal when prompted. This self-signed identity stabilizes the designated code requirement, but does not prevent repeated Keychain prompts: macOS also checks a partition list, which identifies these builds by their changing code hash.

These builds are for this Mac, not notarized distribution. Release builds are signed with an Apple Developer ID and notarized; `apps/desktop/scripts/apple-signing.sh` loads the credentials. Local signing retains hardened runtime and grants Electron JIT and library loading entitlements. It skips online timestamps and individual signatures on non-executable fonts, images and locale packs; the enclosing bundle still seals these files in its resource signature. Native code is signed normally.

For stable Keychain approval across updates, install an Apple-issued signing identity. The updater automatically selects a single available Developer ID Application identity; set `CSC_NAME` explicitly if several are installed or when using an Apple Development identity. A transition from self-signing may still require one Keychain approval. `bun desktop:update` points Avazal Dev at the stable local API at port 3008 and web app at port 3005; `AVAZAL_API_URL` and `AVAZAL_WEB_URL` override them. The main watcher points it at production; `AVAZAL_PROD_API_URL` and `AVAZAL_PROD_WEB_URL` override those.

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
