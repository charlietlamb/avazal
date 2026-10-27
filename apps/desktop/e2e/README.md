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

Visible QA is disabled. Both the runner and launcher reject `E2E_DESKTOP_VISIBLE` before opening an app. A separate AeroSpace workspace and `showInactive()` did not reliably prevent interruptions on this Mac, so they are not sufficient isolation.

The QA bundle has its own identity, `com.avazal.desktop.qa`, starts as an accessory app, and keeps its window hidden and unfocusable. The launcher never promotes it to a regular app. Hidden mode also skips system notifications and default URL handler registration. `09-background-focus.spec.ts` checks native visibility, focusability, focus events and sampled AeroSpace focus during launch. Run Electron verification in an isolated desktop session or VM; these revised hidden-mode checks have not been run on the working desktop.

Native macOS painting checks require a separate desktop session or VM. The native capture helper and prior artifacts remain available, but hidden DOM or renderer screenshots cannot establish that the reported black rectangles are fixed. Do not enable visible QA on the working desktop to collect more evidence.

## Reproduce a reported bug

1. Extract the supplied recording with ffmpeg. Keep the original, sampled frames and a timestamped issue note under `apps/web/test-results/electron-menu` or a new ignored issue folder.
2. Add the smallest test using user controls. Set up saved tabs through local storage when testing restoration; use the isolated API for application data. Do not invoke internal dialog setters or send live provider writes.
3. Run the test before changing product code. Preserve the failure log and artifacts outside the runner's output folder, which the next run replaces.
4. Fix the cause and rerun the same test. Include nearby interactions, first and repeated clicks, dismissal, focus and native rendering where relevant.
5. Inspect saved native screenshots and video, then run the repository checks. Record failures that are not reproducible; a passing DOM assertion does not prove a compositor artifact is fixed.

For intermittent native rendering failures, keep GPU acceleration enabled in the reproduction and attach `app.getGPUFeatureStatus()` output. A GPU flag experiment is evidence only if the original symptom is reproduced and the same interaction passes afterward.
