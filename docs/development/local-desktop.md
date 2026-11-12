# Local desktop updates

Run `bun desktop:update` from the repository root. It builds the renderer and Electron code once, packages Avazal and Avazal Dev with a stable local signing identity, verifies both signatures, and installs them into `/Applications`. It preserves both applications' user-data directories. Quit and reopen running apps to use the update; the command does not interrupt your desktop or take focus.

One-time setup: `bash apps/desktop/scripts/setup-local-signing.sh`. This creates a self-signed identity named `Avazal Local Development` in your default keychain, trusted for code signing only. The private key stays in Keychain; temporary exports are deleted. macOS may request authorization during setup and when the newly signed app first accesses its existing Keychain item. Choose Always Allow for Avazal when prompted. This self-signed identity stabilizes the designated code requirement, but does not prevent repeated Keychain prompts: macOS also checks a partition list, which identifies these builds by their changing code hash.

These builds are for this Mac, not notarized distribution. Release builds still require an Apple Developer ID. Local signing retains hardened runtime and grants Electron JIT and library loading entitlements. It skips online timestamps and individual signatures on non-executable fonts, images and locale packs; the enclosing bundle still seals these files in its resource signature. Native code is signed normally.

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

`package-local.sh` always rebuilds the Electron main/preload bundles after setting the embedded API/web URLs. `AVAZAL_SKIP_BUILD=1` only reuses the renderer. Do not package a previously compiled main bundle: URLs are embedded at build time, not when electron-builder runs.
