# Electron verification

Run tests through `test:e2e`. The script builds the renderer and main process, creates an **Avazal QA** bundle, and starts a disposable database, local API, queues and browser handoff. It does not use the installed Avazal session. External Gmail and Slack traffic uses the existing test stack.

```sh
PATH=/Users/charlielamb/.bun/bin:$PATH \
E2E_DESKTOP_RECORD=1 \
bun run --cwd apps/desktop test:e2e \
  08-chat-regressions.spec.ts 09-background-focus.spec.ts 10-channel-overlays.spec.ts
```

Tests use hidden accessory windows and save renderer video when `E2E_DESKTOP_RECORD` is set. Each regression saves an Electron screenshot and a Playwright trace under `apps/desktop/e2e/test-results`. Open a trace with `bunx playwright show-trace <trace.zip>`. Omit the spec names to run the complete suite.

## Keep the working desktop uninterrupted

Visible QA is restricted to Namespace Devboxes. Both the runner and launcher reject `E2E_DESKTOP_VISIBLE` unless `NSC_INSTANCE_ID` is present. A separate AeroSpace workspace and `showInactive()` did not reliably prevent interruptions on this Mac, so they are not sufficient isolation.

The QA bundle has its own identity, `com.avazal.desktop.qa`, starts as an accessory app, and keeps its window hidden and unfocusable. Visible remote runs promote it to a regular app, activate it and focus its window so native capture has an on-screen target. Hidden mode also skips system notifications and default URL handler registration. `09-background-focus.spec.ts` checks native visibility, focusability, focus events and sampled AeroSpace focus during launch when AeroSpace is installed. The hidden focus check passed on the working Mac on 28 October 2026. Visible verification still requires the isolated Devbox.

Native macOS painting checks require a separate desktop session or VM. The native capture helper and prior artifacts remain available, but hidden DOM or renderer screenshots cannot establish that the reported black rectangles are fixed. Do not enable visible QA on the working desktop to collect more evidence.

## Linux native notification latency

The Slack DM latency spec needs the Slack fake, an isolated Xvfb display with a window manager, and a notification daemon on a private D-Bus session. Xvfb alone does not supply native notifications. Install `xvfb`, `xauth`, `openbox`, `dunst`, and libnotify before running:

```bash
E2E_SLACK_PORT="$(bun scripts/e2e/free-port.ts)" \
E2E_SLACK_CONTROL_PORT="$(bun scripts/e2e/free-port.ts)" \
dbus-run-session -- xvfb-run -a --server-args="-screen 0 1920x1080x24" bash -ec '
  openbox --sm-disable & wm=$!
  dunst & notifier=$!
  trap "kill $wm $notifier 2>/dev/null || true" EXIT
  gdbus wait --session --timeout 10 org.freedesktop.Notifications
  E2E_DESKTOP_DISPLAY=xvfb E2E_DESKTOP_VISIBLE=1 \
    bun run test:e2e:desktop 23-notification-latency.spec.ts
'
```

This checks Electron’s native `show` event for each DM, not just the call to `Notification.show()`. It does not establish banner appearance, sound, or behavior on macOS.

## Remote macOS verification

On the `avazal-dev` Namespace Devbox, install Bun and the locked dependencies, then install Playwright Chromium with `bunx playwright install chromium`. The test stack needs Postgres on port 5433 and LocalStack on port 4566. Run Postgres on the Devbox: the seed performs many queries and can time out over a reverse database tunnel. An SSH reverse tunnel can supply LocalStack while all application windows and servers run remotely.

Run the suite from the remote checkout with `NODE_OPTIONS=--max-old-space-size=8192 bun run --cwd apps/desktop test:e2e`. For native painting checks, add `E2E_DESKTOP_VISIBLE=1` and select `08-chat-regressions.spec.ts 10-channel-overlays.spec.ts`. Keep the tunnel alive until stack cleanup finishes. The hidden focus test runs separately from visible checks.

Use `devbox desktop screenshot avazal-dev --file <path.png>` to inspect the remote desktop without opening a local desktop viewer. Save GPU feature status with the artifacts: the VM's Metal renderer is useful evidence, but does not establish that a physical Mac's compositor bug is fixed.

## Reproduce a reported bug

1. Extract the supplied recording with ffmpeg. Keep the original, sampled frames and a timestamped issue note under `apps/web/test-results/electron-menu` or a new ignored issue folder.
2. Add the smallest test using user controls. Set up saved tabs through local storage when testing restoration; use the isolated API for application data. Do not invoke internal dialog setters or send live provider writes.
3. Run the test before changing product code. Preserve the failure log and artifacts outside the runner's output folder, which the next run replaces.
4. Fix the cause and rerun the same test. Include nearby interactions, first and repeated clicks, dismissal, focus and native rendering where relevant.
5. Inspect saved native screenshots and video, then run the repository checks. Record failures that are not reproducible; a passing DOM assertion does not prove a compositor artifact is fixed.

For intermittent native rendering failures, keep GPU acceleration enabled in the reproduction and attach `app.getGPUFeatureStatus()` output. A GPU flag experiment is evidence only if the original symptom is reproduced and the same interaction passes afterward.

## Updating the local Dev app

`AVAZAL_API_URL=http://127.0.0.1:3003 AVAZAL_WEB_URL=http://localhost:3015 bun run --cwd apps/desktop package:local dev` builds `release/dev/mac-arm64/Avazal Dev.app`. Install that bundle as `/Applications/Avazal Dev.app`. It keeps the `com.avazal.desktop.dev` bundle identity and `Avazal Dev` application name used by source development, so it reuses the existing profile and encrypted session under `~/Library/Application Support/Avazal Dev`. Do not clear that directory or substitute the disposable QA profile when updating. An expired or revoked server session still requires sign-in.

The profile-overlay stress test records native transitions with ffmpeg on the remote Mac; it requires ffmpeg with AVFoundation support. Its screenshots check completed painting, while the recording preserves the intermediate frames for inspection.

## Latest QA evidence

The 28 October follow-up passed 17 hidden Electron checks, 18 design checks and 108 browser checks. Eight native tests also passed on the remote Mac after explicitly activating the QA window. Native recordings cover repeated channel dialogs with a profile open in both themes; message-paint checks exercise hover actions. Artifacts are under the ignored `design-plans/qa-followup/` directory, with counts and limitations in `results.json`.

The route smoke tests do not establish successful billing integration. Autumn is unconfigured in the disposable stack; billing settles to its recoverable error state. Fixture-only previews can also show session-error toasts, so use authenticated integration tests for application behavior.

Design tests reject runtime errors and Vite overlays. Route captures wait for skeletons after network and font settlement. Populated channel tests wait for message content rather than the intentionally hidden introduction. None of these checks alone establishes full screenshot parity or physical-Mac GPU equivalence.

## API connection isolation

The packaged API proxy uses Node’s fetch transport. Do not move it back to `net.fetch`: Chromium’s six HTTP/1.1 connections per origin can be occupied by event streams and slow provider reads, leaving message requests queued. The 28 October live-profile reproduction stalled for over 12 seconds; `19-api-concurrency.spec.ts` reproduces this with six held upstream requests and requires a seventh read to complete within two seconds. `18-api-cache.spec.ts` also keeps authenticated API responses out of HTTP caches. Query caching remains in the renderer.
