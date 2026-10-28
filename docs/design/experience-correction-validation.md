# Experience corrections — 28 October 2026

Baseline: `e6694b27`. This pass fixes the interaction defects established in the product experience audit and checks their sibling surfaces. It keeps Paper's visual language, Slack's conversation structure, and restrained motion. It does not treat screenshots alone as evidence that an interaction works.

## Corrections and contracts

| Surface | Root problem | Correction | User-visible contract |
| --- | --- | --- | --- |
| Conversation side pane | Independent search parameters allowed a thread and profile/linked pane together | Route transitions and search validation select one pane | Opening a profile replaces the thread; the conversation remains usable |
| Reading position | Remount always pinned to bottom; leaving discarded fetched history | Cache the visible message anchor, offset and bottom-follow state alongside retained query history | Switching away and back preserves the reading position |
| Channel dialogs | Programmatic open did not remember the focused trigger | Capture the active opener when starting a dialog flow | Escape/Cancel returns focus to the original control |
| Profile and mention preview | Missing data was treated as loading even after failure | Separate pending, available and failed states; retain known identity and offer retry | A failed request stops the skeleton and can recover in place |
| Chat home, saved lists, directory | The same missing-data/loading conflation | Shared typed failure state and existing inline error primitive | Activity, Threads, Drafts, Scheduled, Sent, Later, People, Channels and Groups can recover without navigation |
| Messages and replies | Failed initial queries left placeholder messages | Explicit recovery in the affected stream/pane | Composer and surrounding navigation remain available |
| Conversation tabs | Empty bookmarks created an entire second row containing only a plus | Keep the add control alongside tabs; show the bookmark row only when populated | No stranded plus below Messages/Files/Pins |
| Connected-provider add controls | Moving the bookmark control could create two adjacent plus buttons | One add menu where both bookmark and provider tab actions exist; direct bookmark action otherwise | One understandable add control per row |
| Cold conversation load | Header metadata arrived after the conversation was published | Fetch structural header data together at the route boundary | Tabs, bookmarks and header dimensions are established before the view appears |
| Header and home counts | Unknown counts and faces occupied different widths | Reserve count/avatar space; cap large home counts at 99+ | Data arriving does not move neighboring controls |
| List footnotes | Placeholder and real list lengths moved explanatory text | Keep footnotes below a growing content region | Short lists and their loading state share a stable footer position |
| DM sidebar | Clock/date labels were clipped; external badge crowded the name | Size the time slot for a full clock and bound the badge | Names and timestamps remain readable |
| Compact panes | Below 1024px the selected pane disappeared even though Electron allows 960px | Shared pane layout replaces sibling content at compact widths | Profile, thread and file-preview actions open a usable pane and close back to retained content |
| Cold message content | Generic invented rows did not match the eventual history | Quiet loading status within the stable conversation/thread frame, with a viewport-sized stream content region | Composer stays available and still; warm visits use cached messages |
| Earlier history | Two fake message rows remained whenever older history existed | Replace permanent skeleton rows with a compact load/retry control | Loading feedback corresponds to an active request; history remains keyboard accessible |
| Loading boundaries | Removing the skeleton wrapper remounted its contents | Keep one stable contents wrapper while toggling loading semantics | Data arriving preserves DOM identity and component state |
| Mail send preflight | Background query invalidation cancelled the check awaited by Send | Run the explicit send check independently, then refresh its cached verdict | Sending and undo complete even during background refresh |
| Mail cold navigation | Server and client mail state disagreed during hydration | Match the client-rendered authenticated chat/settings routes | Reloading mail leaves compose and navigation interactive |
| Hung reads | A healthy server probe automatically retried a timed-out request forever | Keep timeouts in their recoverable error state until explicit retry | A request that never answers stops loading and offers recovery |
| Responsive title bar | Fixed controls crowded the open-tab strip | Reserve a usable tab slot and compact the sync status in narrow headers | Tabs and trailing actions remain within the window |

## Verification loop

1. Record the reported interaction, with the baseline revision and data fixture.
2. Add a user-observable regression: focus, pane count, message anchor, recovery or geometry. Preserve the failing result outside the runner's replaceable output directory.
3. Change the owner of that behavior, then run the same contract and nearby interactions.
4. Record and inspect transitions in native Electron on the Devbox. Keep GPU enabled and capture GPU status. Renderer screenshots cannot establish that the macOS compositor painted correctly.
5. Audit fully loaded screens in light and dark. Require the actual application shell and completed loading state before accepting captures; network idle alone is insufficient.
6. Run the repository checks, package the Dev app, verify its bundle identity, and replace the installed bundle without deleting the session profile or restarting the user's app.

Permanent suites: `29-experience-contracts`, `30-application-review`, `31-chat-recovery` in web E2E; `12-experience-contracts` in desktop E2E. The existing layout-shift suite no longer skips the known chat first-load failures.

## Verification evidence

- Route regressions: three failing cases before the pane correction; all route tests passed afterward.
- Browser contracts: reading position, pane replacement, dialog focus, profile recovery, and empty-bookmark geometry passed.
- Cold-load/layout suite: all 18 cases passed after correction, including previously skipped cases.
- Recovery matrix: all nine affected home/directory views passed controlled request failure and retry.
- Screen audit: all 37 route variants captured in both themes, with no page errors or document-level horizontal overflow. Calendar showed its disconnected state; Billing showed the existing recovery UI because billing is not configured in the isolated stack. Those captures do not establish successful provider integration.
- Native Electron: the final broad run passed 24 paint/behavior cases, including repeated overlays in both themes and the 960px window. All six interaction contracts passed again after the final message-frame correction. One earlier run lost its virtual display and one build exhausted Node’s default heap; neither is counted as product validation. The build succeeded with an 8GB heap.
- Targeted correction rerun: all 50 browser cases passed, including header geometry at six widths with the sidebar open/collapsed, account switching, failed send actions, timeouts, and profile loading DOM continuity.
- Across the initial regression run and corrected reruns, all 470 listed browser cases have a recorded pass. This is cumulative coverage, not a claim that the initial full run passed.
- Final browser comparison and capture pass: all 105 cases passed, including 14 visual comparisons, the conversation paint sweep, loading/pane contracts, the signed-out landing page and all 74 route/theme captures. Previous failing results are retained.
- All 18 chat layout-shift cases passed after the final geometry corrections. The DM timestamp test separately asserts its reserved rectangle is unchanged while excluding only clock-text changes whose old and new rectangles match.
- The 50-tab stress case reaches at least ten distinct retained tabs through the overflow menu and keeps its original one-second switch and 60MB heap-growth limits. The 10,000-message performance and pagination cases passed, including the under-one-pixel anchor tolerance.
- The repository lint, typecheck, unused-code and unit-test commands passed. The web package reports 1,462 passing unit tests; all 27 workspace test tasks succeeded.

Local evidence: `design-plans/experience-correction/` (ignored recordings and logs). Earlier failing contracts remain in `design-plans/experience-audit/`.

## Reference decisions

The requested [Emil Kowalski skills](https://github.com/emilkowalski/skills) favor fast, predictable frequent interactions, interruption support and restraint. [Vercel composition patterns](https://github.com/vercel-labs/agent-skills/tree/main/skills/composition-patterns) inform ownership and reuse. The local Charlie skill governs React/TypeScript changes.

Slack documents adding content from the [top-of-conversation add control](https://slack.com/help/articles/32562841868307-Add-and-manage-tabs-in-channels-and-direct-messages). Linear's [design refresh](https://linear.app/now/behind-the-latest-design-refresh) emphasizes consistent placement for header actions. These are behavioral references; Paper remains Avazal's visual source of truth. This pass did not inspect an authenticated live Slack session.

## Remaining evidence boundaries

Paper access recovered during the final pass. [Paper board 110](https://app.paper.design/file/01M5MVWX9965G95805FF0ZCJZP/p-H-0) (`2CQG-0`, Runtime behavior corrections) now records the corrected tab row and runtime contracts. The index and skeleton board point to this addendum; existing boards were retained. JSX readback verified the written content. No Paper window was brought to the foreground.

A passing VM paint run does not prove that the original intermittent black rectangle on a physical Mac is fixed. Keep that report distinct from deterministic dialog/focus defects and attach a native recording if it recurs. No visible QA or app restart is permitted on the working Mac.

## Local delivery

The signed `com.avazal.desktop.dev` bundle was installed at `/Applications/Avazal Dev.app`, configured for API port 3003 and browser auth port 3015. Its `app.asar` matches the packaged output; strict deep signature verification passed. The existing `Avazal Dev/session.bin` hash was unchanged. The previous bundle is retained with the local evidence. The running app was not restarted; the new bundle takes effect on the next launch.

## Tab-close regression, 28 October

The 12:52 recording showed an inactive tab's close glyph disappearing as the pointer crossed from its label into the close slot. The tab tile inherited Electron's window-drag region; only the link and visible button were excluded. Native clicks in the hidden close slot never reached the renderer. The shared titlebar rule now excludes the entire `[data-tab-id]` tile from dragging, preserving draggable empty header space and the existing visual design.

A browser regression failed with `-webkit-app-region: drag` before the fix and passed afterward. Thirty browser checks cover tab closing, persistence after reload, closing the final active tab, and overflow layouts. The remote macOS Electron build reproduced the failure using a real desktop click: no renderer click event, tab still open. The rebuilt renderer received the same native click and removed the tab. The desktop regression also covers closing an inactive chat tab while Calendar is active. Evidence is retained locally in `design-plans/tab-close/`.

## Desktop tab navigation — 28 October

Command-W now uses the shared tab-strip close action before mail-specific shortcuts. Opening a neighbouring mail tab from chat resolves the mail route explicitly. Chat tab registration depends on its values rather than a freshly created object, preventing a closed conversation from being registered again during navigation.

Three browser regressions failed before the fixes and pass afterward. The final five-case browser run includes the existing drag-region and close-button checks. Two remote macOS Electron regressions pass against the rebuilt renderer: clicking/cycling mixed chat, mail and calendar tabs; closing each active tab into its neighbour and then home; and closing consecutive email tabs without retaining a stale reader. Tests wait for the active tab to render before sending the next shortcut. Repository lint, typecheck, unused-code checks and all 27 unit-test tasks pass; React Doctor reports 100/100 for changed sources. Evidence and native recordings are retained under `design-plans/tab-navigation/`.

## Billing app avatars — 28 October

The shared chat avatar renderer now resolves app emoji through the workspace directory, including aliases, instead of displaying unresolved shortcodes as oversized text. Unknown icons and failed image loads use the existing initial fallback. Paper board `24AG-0` records the fallback rule; its 36px avatar and 640px block with 280px field columns remain unchanged.

An unknown-icon regression failed before the fix and passed afterward. Four browser cases cover custom images and failed-image fallbacks in light/dark at 1440px and 960px, asserting avatar dimensions and absence of row overflow. Their screenshots were inspected. A remote macOS Electron test also passed on the rebuilt renderer. All 27 workspace unit-test tasks, typecheck, lint and unused-code checks passed; React Doctor reported 100/100. Evidence: `design-plans/billing-message-cleanup/`.

## Interruptible navigation and Slack links — 28 October

After the initial app load, chat and scheduling routes no longer await their screen data before committing navigation. The router retains chat bootstrap preloading for the first paint, so cold headers, tabs and bookmark rows do not shift as metadata arrives. TanStack Query owns those reads and forwards cancellation through the chat, mail, calendar and settings APIs. Read deadlines still apply when a caller supplies a cancellation signal; writes retain their existing behavior.

The browser regressions first failed with stalled conversation requests, then passed after the route and query corrections. A native macOS Electron regression exposed a separate transport issue: aborting the renderer fetch did not abort the Request signal supplied to the custom protocol handler. Desktop reads now carry a request identifier, and a validated IPC call cancels the matching upstream controller. Cancellation arriving before the protocol handler is retained briefly, covering that race. The same native regression passes with this bridge. Mixed-tab and Command-W native regressions also pass.

Slack conversation links clicked inside the desktop app resolve against connected Slack workspaces and their accessible sidebar conversations. Supported client, archive/permalink and app-redirect links navigate inside Avazal; message links retain the thread timestamp. Unresolved targets are handed to the installed Slack app on macOS, with the original web URL as fallback if Slack cannot be opened. This does not change macOS's system-wide browser association. Parser tests reject lookalike domains and unrelated URLs. A native Electron test verifies both in-app navigation and dispatch to the Slack fallback.

Evidence and recordings are retained locally in `design-plans/navigation-cancellation/`. The broader layout suite initially failed during setup because it was launched without the isolated stack's database/KMS configuration; those attempts are not counted as UI validation.

The final browser navigation run passed all six cases, including entering chat while workspace metadata is stalled. All 18 layout cases have a recorded pass after correction: 17 in the main rerun and the thread case in an isolated rerun after overlapping test jobs collided on trace output. Sidebar search controls reserve their final width, and the Scheduled tab no longer appears late while capabilities load. Lint, typecheck, unused-code checks and all 27 unit-test tasks passed. React Doctor reported no changed-source diagnostics, with an overall score of 84/100.

The final native rerun initially failed before sign-in because the remote reverse tunnel had disconnected: the local API returned 200, while the remote port was unavailable and Electron received 502. The tunnel was restored with SSH keepalives before repeating the tests. This infrastructure failure is not counted as a product regression or a passing verification.

Release-build native verification passed both tab-navigation cases and upstream cancellation. The Slack-link test passed after waiting for the chat UI to mount before emitting the link, matching when a user can interact with that UI. Its fixture resolves a connected writable channel and verifies fallback dispatch for an unknown workspace. All four native behaviors therefore have passing results against the final build.

The 14:25 tab recording predates the 14:44 local installation. A follow-up remote Electron regression repeatedly switches between existing conversation tabs while the general-channel message request is held open. Every click updates the active tab within the assertion's one-second limit and selects the matching conversation route; leaving cancels the native request without an error toast. This is a responsiveness regression, not a precise click-to-paint benchmark. The test passed against the installed build's artifacts without further product changes. An initial test attempt used an exact sidebar accessible name that excluded the unread count; correcting that locator allowed the interaction check to run. Repository lint, typecheck, knip and all 27 unit-test tasks passed. Evidence: `design-plans/tab-response/`.

## Native message blanking under GPU tile pressure — 28 October

The 15:06 recording came from an app started at 15:01, after the prior installation. It shows stationary message text and avatars losing painted regions during pointer movement; the navigation fix did not address this separate failure. The previous DOM and route assertions could pass while the pixels were absent.

Chromium issue [560371172](https://issues.chromium.org/issues/560371172) describes macOS synthesized clip masks for unequal rounded corners/borders and blank content when mask tiles exceed the rendering budget. Avazal's joined content panel combined `overflow-clip`, right-only rounded corners and a removed left border. Native Electron 45 / Chromium 156 on macOS 26.6.2 reproduced the failure with `E2E_GPU_MEMORY_MB=160`: the message DOM remained intact while every sampled message region lost its bright text pixels. The normal-budget control passed. A runtime A/B changing only the panel to uniform rounded clipping passed at the same constrained budget.

The shared joined-panel style now retains equal radii and equal border widths, extending the left edge beneath the fixed sidebar with compensating padding and a transparent border. This keeps the visible square join and avoids the large synthesized clip mask. It applies to the shared chat, mail, calendar and settings panel. Hardware acceleration remains enabled. The rebuilt production renderer passed all 24 native hover captures at the same 160 MB budget, with a minimum sampled text-pixel retention ratio of 1.0. This confirms the tested clipping trigger; it does not claim every possible GPU or display configuration is covered.

`apps/desktop/e2e/specs/17-message-paint.spec.ts` checks native macOS captures and DOM text separately. It requires a remote visible desktop (`E2E_DESKTOP_VISIBLE=1`); `E2E_GPU_MEMORY_MB=160` enables the constrained-budget regression through the test launcher, never through production settings. Early harness attempts failed because the fixture contained too few visible rows and because hover emoji correctly changed row text; those were corrected before the meaningful failing pixel run. Diagnostic JSON records the GPU configuration and compositor layer tree.

All 24 browser navigation/layout checks passed, including 18 layout-shift cases. Light and dark `/dev/chat` previews were inspected. Lint, typecheck, knip and all 27 unit-test tasks passed; React Doctor reported 100/100 for changed code. Evidence is in `design-plans/tab-response-v2/`, including the source recording's extracted frames, the failing native capture, and JSON from the normal-budget, failing constrained-budget, uniform-clip A/B and rebuilt constrained-budget runs.

Seven nearby native behaviors have passing runs on the rebuilt app: mixed-tab switching/closing, last-mail-tab closing, stalled-read cancellation, profile/overlay interactions in both themes, and workspace-menu/dialog handoff in both themes. The first dark menu run failed its strict RGB equality check by one channel level after closing; the unchanged isolated rerun passed. The initial failure is retained in `native-nearby.log` and `overlay-failure/`, and the retry in `overlay-retry.log`; it is not counted as an initial clean pass.
