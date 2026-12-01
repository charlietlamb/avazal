# Brain overnight defects

Defects found on `brain` by the red team (plan §6) and by any lane that finds one in another lane's code. L7 owns this file; other lanes append through their PRs or tell L7.

## How to file

1. Write the failing test first, on `brain-r<N>/<case-id>` (`r1`–`r4` = areas A–D) or `brain-l7/<unit>`, in `packages/*/tests/redteam/**` or the owning package's test folder. Mark it `test.failing` (bun) so `brain` stays green. Run it and paste the failure under the defect.
2. Add a row to the table and a section below it.
3. Message the owner lane (`other_thread_control send_message`). P0 and P1 also go to the coordinator.
4. The fix lane flips `test.failing` to `test` and fixes the cause in one PR, never weakening the assertion, then fills in "Fixed in".

## Severity

| Sev | Meaning | Blocks |
|---|---|---|
| P0 | Data leak, data loss or a double post | `brain` → `main`; fix within the hour or freeze merges (§8 global stop) |
| P1 | Wrong behaviour on a main flow | `brain` → `main` if open at H13.5 |
| P2 | Edge case | morning report |
| P3 | Polish, including a board mismatch that doesn't change a flow | morning report |

## Open

| Id | Case | Sev | Area | Owner | Summary | Test | Found (H) | Fixed in |
|---|---|---|---|---|---|---|---|---|
| BD-015 | — (baseline e2e) | P2 | Mail inbox | coordinator to assign | `15-gmail-inbox:96`: after the first Gmail import no thread is sorted, so "Needs reply" stays at 0 with "This tab fills in as each thread is sorted" and `ul[data-view="tab:needs_reply"]` never renders within `SYNC_TIMEOUT_MS` (30 s). Also fails on `main` 3f72696 | `bun run test:e2e 15-gmail-inbox` | H3.3 (reported by steward, checked on `main` by L7) | same cause as BD-068, fixed by #976: `:96` passes in dev and production mode. Close when it lands on `brain` |
| BD-070 | — (spec 17 lane 3, dev web server) | P2 | e2e harness (dev mode) | coordinator to assign | In dev mode (`vite dev`), `17-calendar` lane 3 fails 4/4 on `brain` 744c8733 with #976: Team hides "Team planning" as expected, then `page.reload()` never reaches `load`. The trace shows the reload aborting about twenty in-flight chat module imports (the calendar page pulls about 2,700 unbundled modules in its first 3 s), then the new `/calendar` document gets 200 headers but its body never completes and nothing else is requested. The symptom varies by run (reload `ERR_ABORTED`, "Standup" never visible, a screenshot stuck on fonts), and lane 4 hit it once at a `goto`. `main` passed lanes 1–5 in dev mode 5/5. The same spec passes 10/10 in production mode three times, and memory stayed at about 3 GB free. A cold-cache burst of the same module URLs aborted mid-flight did not reproduce it with `fetch`. Traces show the mechanism: about 650 ms after a page connects, its Vite HMR socket closes abnormally ("server connection lost. Polling for restart..."), and the Vite client then reloads the page by itself, aborting every in-flight module, again and again. `DEBUG=vite:hmr,vite:deps` logs no restart or server-sent reload. With `server.hmr: false` (local experiment, not committed) dev runs take 55 s instead of 2.6 min and lanes 3 and 4 pass 2/2, but lane 5 then goes blank: 122 module loads are aborted about 1 s after `/calendar` loads, with no new navigation and no page error. So the dev web server stalls under this module graph in two ways, and the cause below the socket is not pinned. Until it is, run spec 17 with `E2E_WEB_MODE=production` | `bun run test:e2e 17-calendar` (dev) against `E2E_WEB_MODE=production bun run test:e2e 17-calendar` | L7e on spec 17 | |
| BD-071 | — (baseline e2e, production mode) | P3 | Mail read state | coordinator to assign | `07-read-state` fails in production mode on unchanged `brain` 744c8733 (2/4 and 3/4 failing across two runs): after Enter, the opened thread keeps `[data-unread]` ("Expected: 0, Received: 1"), and Shift+U and the inbox count cases fail the same way. It passes 4/4 in dev mode | `E2E_WEB_MODE=production bun run test:e2e 07-read-state` | L7e on spec 17 | |
| BD-074 | — (spec 10, production mode) | P2 | Settings nav | L7f | `10-layout-shift` › first load of /settings/members shifts by 0.0098 (and /settings/organization by 0.0086 in one of two runs): the settings nav and app rail render before `/v1/features` answers (about 370 ms after first paint), then insert Connected accounts, the Mail and Calendar groups and a rail icon, pushing the nav down 167 px (`section "AgentsCoding agentsTriggersIdentitiesAPI" 56,409 -> 56,576`, rail `⌘6` 8,170 -> 8,246). On unchanged `brain` the test timed out on `networkidle` before reaching this assertion | `E2E_WEB_MODE=production bun run test:e2e 10-layout-shift` | L7f | #1005 |
| BD-075 | — (spec 20, production mode) | P3 | Chat | L7f | `20-chat-layout-shift` › first load of /chat shifts by 0.0002: a 26x26 icon button moves from 727,90 to 993,90 about 660 ms after load. On unchanged `brain` the test waited on `networkidle`, which never fires on a signed-in page | `E2E_WEB_MODE=production bun run test:e2e 20-chat-layout-shift` | L7f | #1005 |
| BD-076 | — (spec 83, production mode) | P2 | Triggers | L7f | With Triggers off, opening Settings → Triggers still calls `GET /v1/triggers`: the `/settings/triggers/` loader prefetches triggers and credentials without checking the flag, so `83-triggers-off-empty` › asks nothing of the triggers API fails at `expect(calls).toEqual([])` in light and dark. On unchanged `brain` it timed out on `networkidle` first | `E2E_WEB_MODE=production bun run test:e2e 83-triggers-off-empty` | L7f | #1005 |
| BD-077 | — (baseline e2e, dev and production) | P3 | Mail reader | coordinator to assign | `03-comparison` fails 6/6 golden-text cases (security-alert, slashy-simple-html, gmail-reply-thread, latin1-plain, format-flowed, format-flowed-delsp) on unchanged `brain` 76bda912: the rendered text wraps one line earlier than the golden, e.g. "…in Lisbon, Portugal." now breaks before "Portugal.". Either the reader's column width changed or the goldens are stale | `bun run test:e2e 03-comparison` | L7f (#1005 regression check) | |
| BD-078 | — (baseline e2e, dev and production) | P3 | Mail send errors | coordinator to assign | `14-send-errors` fails 3/3 on unchanged `brain` 76bda912: the toast's `[data-title]` reads "Gmail needs reconnectingAvazal lost access to your Gmail.Reconnect Gmail" instead of just "Gmail needs reconnecting", so the description and action now sit inside the title node (same for "Too late" and "Pick another time") | `bun run test:e2e 14-send-errors` | L7f (#1005 regression check) | |
| BD-079 | — (baseline integration) | P3 | Trigger dispatch test | L4 | `trigger-dispatch.integration.test.ts` › "an off or paused trigger is refused before any thread, key or entitlement read" pauses until `nextDay(SLOT)`, a fixed 2026-12-01T09:00Z, so from that time on the pause has already expired and `expect(pauseOf(paused.trigger)).not.toBeNull()` fails. Also fails on `main` 06ea3b8 | `bun run test:integration packages/ambient` | trigger sensitivity calibration | pause relative to now, in the calibration PR |
| BD-016 | — (baseline e2e) | P2 | Mail composer | coordinator to assign | `15-thread-attachments:20` clicks Send on a reply with an attachment, then waits for a "Send anyway" dialog button that never appears, so it hits the 60 s test timeout. No mail-send confirm with that label exists in `apps/web/src` on `brain` or `main` (only the invite card says "Send anyway"), so either the spec is stale or the confirm was removed. Also fails on `main` 3f72696 | `bun run test:e2e 15-thread-attachments` | H3.3 (reported by steward, checked on `main` by L7) | |
| BD-017 | — (baseline e2e, stale spec) | P2 | Agents run pane | L2 (spec), coordinator to confirm | `40-slack-agent-runs:210` (Slack fake on) expects "…mentioning Claude." on a keyless mirrored run, but #637 renamed the harness to "Claude Code", so the pane says "…mentioning Claude Code." and the assertion never matches. The product copy is right; the spec is stale. Also stale on `main` 3f72696 | `E2E_SLACK_PORT=47311 bun run test:e2e 40-slack-agent-runs` | E2a (L7) | |
| BD-019 | — (baseline integration, quarantined) | P2 | Chat surfaces API | L2 (coordinator, 11:16Z) | `apps/server/tests/chat/chat-surfaces-api.integration.test.ts` fails 5 of its cases on `brain` bdda083. It has been in `scripts/e2e/quarantine.txt` since #327 (2026-11-16), so `test:integration` never runs it. The canvas and huddle routes now return other open-in-Slack links (a canvas is `slack://file?…id=F0CANVAS…` / `app.slack.com/docs/…`, not the channel; a huddle is `slack://channel` / `app_redirect`, not `slack://huddle`), the list read has no `columns` or `items` (`read.body.columns.map` and `list.body.items.length` throw), and the canvases index misses an expected entry. Either the routes regressed or the expectations went stale when the link and list shapes changed; the owner decides which, then fixes it and un-quarantines the file. The calendar API and Gmail push files are also quarantined and fail too, but they're out of brain's scope and recorded as pre-existing in the report | `E2E_QUARANTINE=only bun run test:integration apps/server` (chat surfaces: 5 fail) | break-it (reported by L4, confirmed by L7) | |
| BD-022 | — (review, non-blocking) | P3 | Drafts check | L3 | `claim_beside_gap` (`claimsBesideGap` in `packages/ai/src/domain/drafts/check-draft.ts`) only catches English inclusion phrasings in a sentence without a colon. Three forms get through: a colon before the gap, which the label exemption allows ("It would be included in your current plan: {{gap:2}}"); other inclusion phrasing ("part of your current plan {{gap:2}}"); and non-English forms ("incluido en tu plan {{gap:2}}"). No eval run has hit it yet (draft-02 was clean in final-freeze runs 1–4). Suggested fix: compare the sentence's text outside the gap with the question the gap answers, instead of matching phrases | unit case per form in the check-draft tests | R2 review of #798 (reported by L3) | |
| BD-023 | — (found by L6 on BD-021) | P2 | Shell navigation | L6 | ⌘1, or a click on the Home tile, before the chat sidebar query loads goes to a bare `/chat`, and Home isn't marked current (`useSpaceSearch`) | desktop `06-chat` (L6) | BD-021 work (reported by L6) | |
| BD-024 | — (baseline desktop e2e) | P2 | Desktop chat shell | L6 (reported), coordinator to confirm | `apps/desktop/e2e/specs/06-chat.spec.ts` fails on plain `brain` on Linux (steward on 8d80110: 7 pass, 5 fail): "inactive chat tab clickable through its close slot" (on Calendar), "native menu carries chat's commands", "⌘W closes the chat tab, not the window", "tab shortcuts reopen, pick and step back", and a ⌘K flake (L6: 3 of 10 on brain) where a blank "New tab" is still active, so ⌘K opens the inline new-tab menu instead of the Command menu dialog. For the flake, the test should wait for the chat tab to be active or accept the inline menu. "⌘1 to 3 switch spaces" also fails there; that one is BD-021, fixed by #807 | `bun run test:e2e:desktop 06-chat` | BD-021 work (reported by L6 and the steward) | |
| BD-025 | — (break-it fuzz, pre-existing) | P2 | Mail privacy | coordinator to assign (mail; also on `main`) | Opening the inbox makes the server fetch URLs that the email renderer strips and never loads. `ImageLinks` (`packages/mail/src/services/media/image-links.ts`) signs a proxy link for every `src` attribute whatever the element, so the seeded hostile mail's `<iframe src="https://evil.avazal.test/frame">` becomes `/v1/mail/image/…`. Thread warmup (`apps/web/src/mail/threads/thread-warmup.ts`, `SAME_ORIGIN_IMAGE`) then preloads every ` src="/v1/mail/…"` in a read thread as an image from the inbox page, so the proxy requests the frame URL: a sender can tell the thread was warmed even though the frame is removed. In the offline stack the fetch returns 404 (`Sec-Fetch-Dest: image`, referer `/?tab=all`). Fix: sign only `<img>`/`<source>`/`<image>` URLs, and have warmup read image URLs from those elements only | `FUZZ_SEEDS=3 E2E_QUARANTINE=only bun run test:e2e 22-chat-fuzz` (fails 3/3 on `http 404 GET /v1/mail/image/vyiEDrrM8J1jm7_997A3-T`) | break-it fuzz (L7) | |
| BD-027 | — (eval gate, owed) | P3 | Drafts evals | L3 | #798 (drafts) merges into `brain` on the owner's decision without the two-clean-runs eval streak. The streak is still owed on `brain` once eval keys are available: six frozen runs on 4970a19 had no clean pair. Known misses: draft-25 (retry too short at ratio 0.49 in 3/6 runs, a non-first-person filler sentence in 2/6) and a one-off invented launch-timing fact in draft-12. Details in #798's PR body | `bun run eval:drafts` twice in a row on `brain`, both clean | #798 (reported by L3) | |
| BD-029 | — (E3 Paper comparison, `2MR-2`) | P3 | Triggers editor chips | unassigned (coordinator routes after W3b) | The editor's route, condition and agent chips (`RemovablePill`/`ChipPill`, which use the `chip` `sm` badge) are smaller and lighter than board `2MR-2`. The app draws them 18 px tall, 11 px `text-2xs` medium on line height 14 px, `text-ink-muted`, 6 px side padding and a 4 px gap. The board's chip (`5A9-0`, via `get_jsx`) is 22 px tall, 12 px/16 px medium, `--color-ink-secondary`, 7 px left and 4 px right padding, a 5 px gap, a 12 px close glyph, `--color-chip` fill and a 0.5 px inset hairline. It looks the same in light and dark. `ChipPill` is shared with `settings/slack` (`emoji-choice`, `default-agent-menu`), so the fix (likely `md` or a `ChipPill`-specific size) needs those boards checked too. The in-chat tracking pill (`AmbientChip`, also `ChipPill` `sm`) is 18 px against board `PW-2`'s 20 px (`13J-2`: 11 px/14 px medium, 6 px left and 7 px right padding), with matching type and colour, so the boards don't agree on one chip size either: 22 px with 12 px type on `2MR-2`, 20 px with 11 px type on `PW-2`. `md` (20 px, 7 px sides, 12 px `text-xs`) has `PW-2`'s height but not its type, and matches `2MR-2` in neither | `2MR-2-*-{light,dark}.png` from the E3 full run against Paper `2MR-2` | E3 Paper comparison (L7) | — |
| BD-031 | — (Paper comparison, `9Y-2`) | P3 | Owed view | L5 | Two differences from board `9Y-2` on `brain` 699557a7: the header count sits at the far right of the bar ("Owed … 3") instead of beside the title ("Owed 5"), and row times use the long relative form ("1 hour ago", "3 hours ago") where the board uses the short form ("1h", "25m", "2d", "Yesterday"). Layout, groups (Yours, Customers waiting), the channel pill, the reason column and hover actions match, in light and dark. Still the same on `brain` 82314a5d after #814 (L7c recapture). That recapture also shows two smaller differences: the channel pill is a square grey tag where the board draws a rounded outlined chip, and the empty state adds an illustration the board doesn't have (copy matches) | `OWED_SHOTS=<dir> bun run test:e2e 71-assistant-owed` (`owed-populated-*`, `owed-hover-*`) against Paper `9Y-2` | Paper comparison (L7) | |
| BD-044 | SR-02 | P2 | Slack ingest, reactions | L9b | When `reaction_removed` arrives before `reaction_added` and Slack ends with no reaction, the stored row keeps `{eyes, U0ALICE}`. `packages/chat/src/repositories/apply/apply-reactions.ts` re-inserts on add and deletes on remove with no event timestamp, so the late add wins. The file is identical on `main` (not run there) | `packages/chat-sync/tests/fuzz/integrity-slack-ingest.integration.test.ts:408` | L8 fuzz, `brain` 42e9dba2 | #910. Known limit: reactions loaded from a message snapshot (`ReactionsReplaced`) carry no event time and keep the apply time, so a real remove whose `event_ts` falls between the snapshot fetch and its apply is skipped until the next snapshot |
| BD-047 | SC-02 | P2 | Schedules, DST | L9b | `nextSlot` loses a slot that a DST gap shifted when it is recomputed after the gap ends: America/New_York, Sunday 02:30 on 2026-03-08, computed from 07:10Z returns Mar 15 instead of 07:30Z that day. Any edit or reschedule inside that window hits it (SC-12, SC-16, SC-18) | `packages/ambient/tests/fuzz/domain-schedule.property.test.ts:294` (on `brain-l8/fuzz-domain`) | L8 fuzz, `brain` 42e9dba2 | #879 |
| BD-048 | LK-18, UX-01, UX-02 | P2 | Draft DMs | L9b | The draft DM builders in `packages/ambient/src/domain/assistant/draft-dm.ts` (`quoted`, `section`, `note`) don't escape mrkdwn, so `<!channel>` or a forged `<https://evil.example\|Approve>` in a draft or a failure reason reaches the DM as-is. `draftFailedDm` takes an unbounded `reason`, so a reason over 2,000 characters gives a schema-invalid context block. `section()` clips with `slice(0, 3000)`, which can leave a lone surrogate | `packages/ambient/tests/fuzz/domain-draft-dm.property.test.ts:173`, `:196`, `:222`, `:236` (on `brain-l8/fuzz-domain`) | L8 fuzz, `brain` 42e9dba2 | #872 |
| BD-049 | LK-09 | P2 | Tracking reply check | L9b | `hostOf` in `packages/ai/src/services/tracking/reply-check.ts` matches `startsWith("http")` case-sensitively, so `HTTPS://GITHUB.COM/x` and a trailing-dot host (`github.com./x`) don't count as internal links in a shared channel | `packages/ai/tests/fuzz/domain-injection.property.test.ts:106`, `:117` (on `brain-l8/fuzz-domain`) | L8 fuzz, `brain` 42e9dba2 | #872 |
| BD-053 | LK-11 | P3 | Trigger route checks | L9b | `POST_WORDS` in `packages/ai/src/domain/triggers/route-checks.ts` treats "blog post" and "post-mortem" as asking to post | `packages/ai/tests/fuzz/domain-injection.property.test.ts:369` (on `brain-l8/fuzz-domain`) | L8 fuzz, `brain` 42e9dba2 | #872 |
| BD-054 | UX-05 | P3 | Describer | L9b | Only the API schema caps describer input at 1,000 characters. `TriggerDescriberLive.describe` calls the model on a 10,000-character input, so every entry that skips the API schema (the A5b Slack DM) has to cap the input itself | `packages/ai/tests/fuzz/domain-injection.property.test.ts:434` (on `brain-l8/fuzz-domain`) | L8 fuzz, `brain` 42e9dba2 | #872 |
| BD-055 | RX-04 | P3 | Reaction settings | L9b | `reactionsApart` in `packages/schema/src/chat/messages/saved.ts` accepts two verbs that share one trigger emoji. `verbOf` then answers only the first, so the second verb never fires | `packages/ambient/tests/fuzz/domain-reactions.property.test.ts:200` (on `brain-l8/fuzz-domain`) | L8 fuzz, `brain` 42e9dba2 | #872 |
| BD-056 | — (match fuzz) | P3 | Trigger drafts | L9b | `TriggerDraft` accepts a blank `Contains` about-text, and `aboutTopics` then hands an empty topic to the labeller | `packages/ambient/tests/fuzz/domain-match.property.test.ts:629`, `:643` (on `brain-l8/fuzz-domain`) | L8 fuzz, `brain` 42e9dba2 | #879 |
| BD-057 | SC-01 | P3 | Schedules, DST | L9b | Two zone edges. A gap shift past midnight gives one local day two slots (America/Scoresbysund, 2046-03-25, Saturday and Sunday at 23:00). A calendar day that was skipped fires on the next, unlisted weekday (Pacific/Apia, 2011-12-30, historical only) | `packages/ambient/tests/fuzz/domain-schedule.property.test.ts:313`, `:326` (on `brain-l8/fuzz-domain`) | L8 fuzz, `brain` 42e9dba2 | #879 |
| BD-003 | — (baseline) | P2 | Slack dev app | owner (local follow-up, §9 Q10) | The dev Slack app has no App Home and only `chat:write`, `channels:history`, `channels:read`, `chat:write.customize`, `channels:join`, so `views.publish` returns `not_enabled`; real-Slack Home, modal and unfurl checks can't run until `infra/slack/manifest.dev.yml` is applied | real-Slack tier (§7 T3) | H0.6 (L2) | |
| BD-035 | — (evaluator B2) | P2 | Slack draft Edit | L2b (coordinator, after #854) | The Edit button on a draft DM opens nothing. `AssistantIntents.modalFor` returns `Option.none()` for `edit_draft` (and `settings`) at `apps/server/src/assistant/assistant-intents.ts:186-188`, so `openFor` opens no modal. `slack-app-implementation.md:320` and `:524` specify a prefilled Edit modal (`ModalKind` `edit_draft`, plan §2) | none yet. Fake Slack: click Edit on a `draft_ready` DM and expect `views.open` with the draft prefilled | evaluator on 42e9dba2; L7d rechecked on 71f856114 | |
| BD-036 | — (evaluator B3) | P2 | Slack agent picker | L2b (coordinator, after #854) | The live agent picker is a stub. `SlackInteractionsRouteLive` provides `AssistantPicksNone` (`apps/server/src/layers/brain-l2.ts:23`), so `picks.forAsk` returns no agents and the `pick_agent` modal (D0 picker) has nothing to choose | none yet. Fake Slack: open Pick agent on an ask in an org with a connected agent and expect it listed | evaluator on 42e9dba2; L7d rechecked on 71f856114 | |
| BD-037 | — (evaluator B4) | P2 | Trigger matching | L4 | Trigger priority conditions never match. `subjectOf` passes `priority: []` and `label: []` (`packages/ambient/src/domain/triggers/match.ts:73-74`), and `matchLabel` takes no `priorityOf`. triggers-v2.md:115 and :125 call for per-viewer priority from each owner's own verdict (`resolve(label, ownerFacts)`, with `gateUrgent` and `withinBudget`) | `trigger-priority.integration.test.ts` › "B4: …" in #868, which fails when the fix is reverted. A rule with `priority Is urgent` should match a message its owner's verdict marks urgent, and not match one marked urgent only for another member | evaluator on 42e9dba2; L7d rechecked on 71f856114 | fixed by #868 (569184383, stacked on #851), close when it lands on `brain` |
| BD-038 | — (evaluator B5) | P2 | Trigger dispatch | L4 | A matched fire runs inline instead of being enqueued. `TriggerMatchesDispatch.onMatch` calls `dispatch.fire` directly (`packages/ambient/src/services/dispatch/trigger-dispatch.ts:162-163`), while triggers-v2.md:151-152 make `TriggerMatches` enqueue-only (`FireTrigger`, group = trigger id). `labels.ts` inserts the label at :144 and announces at :161, and a retry stops at the insert (`return []`), so a fire that fails, for example on a defect in dispatch, is lost and never retried | `trigger-dispatch.integration.test.ts` › "B5: …" in #868, which fails when the fix is reverted. Make `TriggerDispatch.fire` fail once for a matched label, then retry the label job: expect the fire to run once | evaluator on 42e9dba2; L7d rechecked on 71f856114 | fixed by #868 (569184383, stacked on #851), close when it lands on `brain` |
| BD-040 | — (E3 Paper comparison, `146-2`) | P3 | Triggers list spec | L6b | `apps/web/e2e/specs/62-triggers.spec.ts:119`, "a suggested rule reads Suggested and turns on from its row", is still `test.fixme` ("agent create lands in #774"). #774 merged at 9fe43190a, so the case can run. Turn it on and fix whatever it finds | `bun run test:e2e 62-triggers` with the case as `test` | E3 (L7), filed by L7d | fixed by #881 (0653d309f): the seed now creates the rule as an agent over MCP `triggers_create`, so it can be Suggested; the case runs as `test`, 6/0 light and dark. Close when it lands on `brain` |

## Closed

| Id | Case | Sev | Owner | Summary | Fixed in |
|---|---|---|---|---|---|
| BD-067 | — (main sync, #955) | P1 | L1, fixed by L10 | #747's S0 rule refused any key not minted for a run on `x-avazal-run`, but nothing outside tests mints run keys, so a real agent could not report, ask or save artifacts for its run, and `main`'s `74-artifacts` failed in `beforeAll` with 403 `OutsideRun`. A member's own key may now act for a live run they requested; a run key still acts only as its run | #958 |
| BD-068 | — (spec 17 lane 1, e2e fixture) | P1 | L7e | `17-calendar` lane 1 never showed the "Planning sync" thread, on `brain` cd7d159a and on unchanged `main`. Not a product regression: the stack's Jev fake in `stack-gmail-fake.ts` answered every question as `noul`, the classify ask also has a `choice` question, and the Jev client rejects that answer, so every `Classify` job failed with `JevError` and nothing was sorted into Needs reply (also BD-015's cause). The fake now encodes through `jevReply`, the in-memory Jev's wire encoder, from `stack-jev-fake.ts`. `apps/server/tests/mail/stack-jev-fake.test.ts` decodes the real classify ask's reply and fails with the old encoder (`jev answer undecodable`) | #976 |
| BD-069 | — (spec 17 lanes 6 and 7, date rot) | P1 | L7e | `17-calendar` lanes 6 and 7 seeded "NY Friday" on the fixed date 2026-10-30. Calendar sync covers 30 days back, so from 2026-11-30 that event wasn't synced and the lane failed on `brain` and `main`. The spec now seeds the Friday and Sunday around the nearest New York DST change inside the synced window, falling back to Sydney's April change when no New York change is in range. Production mode: 10/10, three times | #976 |
| BD-072 | — (spec 80 DM Edit link, test wait) | P2 | L7f | `80-trigger-describe:305` waited for `networkidle` after `page.reload()`, which never fires on an authed page: `useNotices` opens `GET /v1/notices/events` with `fetch` (the trace shows it as the only request still open, `text/event-stream`), and Playwright 1.64.1 drops only `EventSource` requests from network idle. Reverting 7a36273f's uncached session check left the stream open and the test still failing, so it's the wait, not a stream that used to close. The spec now waits on what a second describe would change, the box's result panel staying empty, then counts describe calls; a reload-only stray describe fails it 3/3. Every other signed-in `networkidle` wait in `apps/web/e2e/specs` (specs 10, 20, 30 and all three in 83) now waits on the page's own ready element with no `[data-skeleton]`, `[data-measuring]` or `[aria-busy=true]` left (`e2e/loaded.ts`), the signed-out landing waits in 19 wait for the lit canvas, and a Biome plugin (`e2e/lint/no-networkidle.grit`) fails `ultracite check` on any `networkidle` in the specs. That surfaced BD-074, BD-075 and BD-076, which the timeouts had hidden. Production mode: 14/14, three times | #988 |
| BD-045 | QF-08 | P2 | L9a | A failed `TrackRun` enqueue at run settle was dropped. `run-settled.ts` now enqueues through the shared `retryingEnqueue` (`packages/jobs/src/retry-enqueue.ts`, jittered backoff with 3 retries). A transient failure is retried; an exhausted one still dies inside the observer and #844's containment logs it at ERROR (RS-06 unchanged). QF-08 in `apps/server/tests/fuzz/integrity-queue-failures.integration.test.ts` passes, and fails with the retry removed | #886 |
| BD-064 | — (evaluator, RouteRun at settle) | P2 | L9a | A failed `RouteRun` enqueue at run settle was logged at ERROR by `AmbientQueueLive` (`apps/server/src/assistant/ambient-jobs.ts:79-82`) and never retried, so the run's Channel draft and List row were lost: the trigger tick resends only Notify receipts. `RoutesOnSettled` and `TrackingOnSettled` in `run-settled.ts` enqueue through the same `retryingEnqueue` as BD-045, one fix for both job kinds. `apps/server/tests/agents/run-settled.test.ts` › "BD-064: a RouteRun whose enqueue fails once is still queued" passes, and fails with the retry removed. Once every retry is spent, #904's `routes_queued_at` recovery on the trigger tick re-queues it | #886 |
| BD-046 | QF-03 | P2 | L9a | One failed Home refresh enqueue aborted the later batches. Each batch now enqueues through `retryEnqueue`, which retries and then logs `home refresh not queued` at ERROR without aborting, so every batch is attempted. QF-03 passes, and fails with the retry removed | #886 |
| BD-050 | QF-04 | P3 | L9a | `refreshHome` in `tracking-live.ts` used a WARN that swallowed the failure; it now uses `retryEnqueue`. QF-04 passes, and fails with the retry removed | #886 |
| BD-051 | CC-02 | P3 | L9a | `claimedBy` clears `closedAt` when it reopens a done ask. CC-02 (integration and property) passes, and fails with the clear removed | #886 |
| BD-052 | CC-03 | P3 | L9a | `Told` applies only to a shipped ask and never earlier than its ship time. CC-03 (integration and property) passes, and fails with the guard removed | #886 |
| BD-059 | PD-08 | P3 | L9a | `MessageArrivals` used a WARN that dropped a ClassifyChat job whose enqueue failed; it now uses `retryEnqueue`. The new `PD-08` test in `packages/ai/tests/ambient/message-arrivals.test.ts` passes, and fails with the retry removed. A queue that stays down past the retries still loses the job, now with an ERROR log | #886 |
| BD-042 | AK-17 (fuzz) | P2 | L9a | A NUL byte in a path id reached Postgres (22021) and answered 500. Every prefixed id schema now builds on one shared schema (`packages/schema/src/ids/prefixed-id.ts`) that refuses control characters, so a forged id fails decoding at the boundary and the route answers 4xx. The 5 e2e routes in `90-assistant-api-fuzz.spec.ts` and AK-17 in `trigger-forged-ids.integration.test.ts` are plain passing tests. Neutralising the guard fails all of them again | #885 |
| BD-043 | FF-02 | P2 | L9a | The public triggers API ignored the `triggers` flag. The assistant handlers' `features.require` gate moved to `apps/server/src/workspace-features/feature-gate.ts`; the public assistant and triggers handlers both use it, so triggers-off answers 403 `FeatureOff` like the dashboard. `feature-flags.integration.test.ts` FF-02 passes, and removing the gate fails it | #885 |
| BD-058 | — (API fuzz) | P3 | L9a | `proxy.ts` no longer forwards `content-length` or `transfer-encoding`, so `fetch` frames the body it actually sends (unit test, which fails with the strip removed). The keep-alive e2e (with a bodyless control) passes against the production build. Under `vite dev`, Nitro's dev bridge still loses the next pipelined request after a GET body, before `proxy.ts` runs. A raw probe shows the API answers both requests directly, and the 400 carries Nitro's dev-middleware `vary` header. That case stays `test.fail` in dev only, as an upstream Nitro issue | #885 |
| BD-062 | UX-06 | P3 | L6b | A trigger name over the 60-character cap was silently refused: the Name input in `trigger-editor.tsx` had no `maxLength`, so 200 characters typed in unclipped and Save went disabled with no message. The schema now exports `TRIGGER_NAME_MAX`, which drives both validation and the input's `maxLength`, and a reserved-space "60 characters max" hint shows at the cap. `91-triggers-ui-fuzz` › "a 200 character name is clipped or explained" runs as `test` and passes | #928 |
| BD-063 | UX-06 | P3 | L6b | The Settings → Triggers table shifted as it loaded: the Scope pill widened from 84 to 91 px when the tab count resolved, and the Agent column narrowed from 74 to 46 px ("Pick an agent" → "Scripted"). The triggers route loader now preloads the triggers list and agent connections, so both render final on first paint. `91-triggers-ui-fuzz` › "a table of plain names loads with zero layout shift" runs as `test` and passes | #928 |
| BD-041 | — (main sync) | P1 | L0s | `brain` and `main` numbered different migrations the same: `brain` had `0107_brain` to `0111_access_grants` against main's `0107_agent_connections`, `0108_agent_oauth` and `0109_agent_devices`, so `brain` couldn't merge into `main` (plan §1 step 6). #921 renumbered brain's migrations after main's `0112_agent_identity_transfer`, and #955 renumbers them again after main's `0113_agent_artifacts` and `0114_viewable_shares`: brain's chain is now `0115_brain` to `0121_chat_file_canvas`, drizzle-generated, with main's files byte-identical. Verified on Postgres 16: a fresh database and a seeded database at main's chain both reach 122 migrations with identical `pg_dump -s` schemas, the seeded run keeps its `connection_id`, and a second `generate` reports no changes | #921 (0fad426d) + #955 |
| BD-032 | — (W4 A5b work, reported by L2b; evaluator B1) | P2 | L2c | `app_home_opened`, the welcome DM and link unfurls did nothing end to end: `AssistantHome` was `AssistantHomeNoop`, with no Home renderer, no welcome and no service from `LinksShared` to `SlackSurfaces.unfurl`. #854 routes `HomeOpened` to `RefreshHome`. #908 adds `renderHome`, `AssistantHomeLive` (records `home_opened_at`, sends one receipt-backed welcome, publishes Home and Home settings) and `LinksShared` → `UnfurlLinks` → `LinkUnfurls`, which shows content only when both the poster and the channel audience may see it. On the Slack fake, E-01 (`assistant-home.integration.test.ts`) opens Home twice and pastes an `/o/` link: one Home publish, `home_opened_at` set, one welcome, one `chat.unfurl`. E-01 fails with the Home publish or the `link_shared` route reverted | #908 |
| BD-066 | LK-18 (gap in BD-048's fix, #872) | P2 | L2c | `escapeGrapheme` in `packages/slack/src/render/text.ts` looked up `ESCAPES` by whole grapheme, so a `<` joined to a combining mark (`<` then U+0338 COMBINING LONG SOLIDUS OVERLAY) was one grapheme that missed the table, and a raw `<` reached Slack through `escaped`, `escapedClip` and `mrkdwn`, enough to forge `<!channel>`. `FC_SEED=1955655605` fails `domain-draft-dm.property.test.ts` "a failure reason with <!channel>" on `brain` 9ab984be. Each grapheme now escapes its own `&`, `<` and `>`, and clipping still never splits a grapheme or an entity; `tests/render/text.test.ts` covers the case | #908 (cd7d159a) |
| BD-065 | — (W4 gate e2e, test race) | P2 | L6 | `64-trigger-past-matches:138` "Not a match removes one · light" failed every run on `brain`, before and after #921 (0fad426d). After `page.reload()` the dismissed match was back: 4 rows, expected 3. Not a product bug. `useNotAMatch` removes the row optimistically and then POSTs `/v1/triggers/:id/misses`, and the spec reloaded as soon as the row disappeared. A probe showed the POST leave 17 ms before the reload, get no response, and leave no `ambient_feedback` row 3 s later, so the reload killed it before the server handled it. Light failed because it runs first on a cold stack; dark ran warm and won the race. The spec now waits for the misses response, asserts it is ok, then reloads. The `ambient_feedback` count check is unchanged | #952 |
| BD-060 | RD-10 | P2 | L4 | `Triggers.create` and `Triggers.update` never checked a Schedule's `when.reads`, so a schedule reading a private channel its owner isn't in was saved. #878 runs every read through the same batched roster check as routes: a read must be in the trigger's organization, and unless it is an open internal channel (`isOpenInternal`, so not shared and without guests) the owner must be an active member. RD-10 (`packages/ambient/tests/fuzz/gap-schedule-reads.integration.test.ts`) now runs as `it.effect` and passes, as does BD-060 in `triggers.integration.test.ts`, which also refuses an external shared channel the owner never joined | #878 |
| BD-034 | DS-07 (review of #826, R1) | P3 | L4 | The DS-07 describe limit was counted in a per-process `Ref` (`packages/ambient/src/services/describe-rate-limit.ts`), so N server instances allowed a member about N × 30 describes a minute. #849 moves it onto the shared `RateBudgets` store (`chat_rate_budgets`) as a token bucket per member: a burst of 30, then one call back every 2 s, so 30 a minute sustained across all instances. `packages/ambient/tests/describe-rate-limit.integration.test.ts` › "two instances on one store share the limit, so the 31st call across both is RateLimited" fails with the old `Ref` limiter | #849 (72b3a7703) |
| BD-039 | LR-09, LR-10 (evaluator B6) | P1 | L4 | `Triggers.create/update` skipped the route-membership check in triggers-v2.md:81, so a rule could post into a channel its owner isn't in, or write a list in a shared conversation. Both now refuse with `HttpApiError.Forbidden`: a `List` route in a shared conversation (LR-09) and a `Channel{post}` or `List` route in a conversation the owner isn't in (LR-10) | #846 (d1a9480b8) + #851 (0c6c78ea8) |
| BD-033 | — (A1.4 access review, reported by the coordinator) | P1 | L1b (A1.4) | A removed org member, or a user whose chat account is deactivated, kept receiving chat events: `ChatEvents.list` checked neither the account status nor a live `member` row. Both it and `ownedBy` now use one predicate that requires an active account and a live member row, and each stream caches its audience (`Effect.cachedInvalidateWithTTL`), invalidated by `Resync` or a membership `Changed`. Known window (R3, non-blocking): while `revokeAtProvider`'s Slack call is in flight, `Typing`, `AgentStatus` and `AmbientChanged` still reach the cached audience until the next `Changed`, the departure events, the 30 s TTL or `sessionCheck` (≤25 s); none carries message content | #855 (e90296dd6) |
| BD-061 | — (gate integrity, semantic merge conflict) | P1 | steward | `brain` ddca3da23 failed `bun run typecheck` in `apps/server` with 291 errors, so every lane's pre-commit hook failed from 18:25Z to 18:42Z. The root error was `apps/server/src/http/access-cases.ts:1` TS2307 "Cannot find module '@avazal/access/domain/errors'". #845 (71f856114) removed `@avazal/access` from `apps/server/package.json`, and #836 (00b138f92, A1.1b), built on the older base, added `access-cases.ts`, which imports it. Each PR's gate passed on a stale `node_modules`, where the dependency still resolved; gates now begin with a clean frozen-lockfile install. Repro: `cd apps/server && NODE_OPTIONS=--max-old-space-size=6144 bun run typecheck` | #880 (5e4c23031) |
| BD-026 | — (baseline e2e, pre-existing on `main` since #656) | P2 | L5 | A todo created below the fold never painted: #656's windowed rows rendered an empty cell outside the visible set, and New Item appended the row at the end of the list, so `43-todo-latency` › `budget` saw "create item → row shown" never resolve and "Create more → title cleared" take about 300 ms. #814 pins and scrolls the created row into view (decided by the coordinator). Steward gate on #814: 43 in production mode 6/6 including `budget` (three reruns at 61–68 ms; one earlier over-budget sample came during an OOM kill in comments code #814 doesn't touch). L7c on `brain` 82314a5d, production mode with the Slack fake: 43 6/6 including `budget`, 0 skipped | #814 (82314a5d) |
| BD-030 | — (review, non-blocking) | P2 | L4 | A trigger pause or turn-on notice was lost if the jobs queue was down when it was sent: `AmbientNotices.send` stored the receipt, the `DeliverNotice` enqueue failed, and nothing picked up stored, unqueued receipts later. #821 marks a receipt `queuedAt` once its job is queued, and every trigger tick resends Notify receipts older than 2 minutes and younger than a day that have neither `queuedAt` nor `dmTs` and aren't undone, under the receipt-id dedup key. NT-23 (a trigger-paused notice whose enqueue fails is resent by the next sweep and DMs once), NT-27 (the same for an urgent notice), NT-24 (a queued notice is never resent), NT-25 (a delivered notice is never resent) and NT-26 (undone and day-old notices are left alone, and only the notice's own recipient is DMed) pass in `test:integration packages/ambient` on `brain` 88be8593c (L7c: 175 pass, 0 fail, no leaks) | #821 (88be8593c) |
| BD-028 | — (E3 full e2e, stale spec) | P3 | L7 | `54-hidden-app-tabs:36` failed 2/2 on `brain` d8610335: #753 made `/v1/features` a record of all four switches, but the spec stubbed only `{ gmail, calendar }`, so the response failed to decode and the Mail tabs were never pruned with Gmail off. The product was right; the spec now stubs all four keys and passes 2/2 | #819 |
| BD-014 | SP-20 | P1 | L1 + L2 | A large Slack list (about 500 items or more) never loaded ("Slack is busy") because `listPages` paged `slackLists.items.list` one page at a time on the shared tier-2 bucket, and `ITEM_PAGES = 10` cut every list at 1,000 open items. #800 snapshots each shared list in the background with no cap. `large-list-items.test.ts` now runs as `test` and passes, and fails with "1000 received" if the cap comes back. On `brain` 9f9eef90 with the Slack fake, `75-shared-list` passes 3/3 including SP-20 and `76-shared-item` passes 2/2 (steward). L7: serial 75 passes 5/5 on #783 74d9afe7 + #800 e5c4c75e | #800 (98a15b4e) |
| BD-018 | — (gate integrity) | P2 | L7 | `drafts.property` and `mime.property` called `FastCheck.assert` directly, so `FC_RUNS` and `FC_SEED` never reached them (always 100, 300 or 200 runs): break-it's 10,000-run pass skipped them and a failing seed couldn't be replayed | #799 |
| BD-020 | — (gate integrity) | P2 | L7 | `22-chat-fuzz` reported false failures on seeds 1, 4, 6, 7 and 8. The delivery checks read the virtualized message stream, so a stored message outside the viewport counted as lost (the traces show 201 POSTs and the message in every later `GET /messages`). Command-K "ran" left the engine on Settings. Quarantine entries prefix-matched, so `seed 1` and `seed 2` also hid seeds 10–29 | #801 |
| BD-021 | — (break-it fuzz, rescoped by L6) | P2 | L6 (coordinator, 11:16Z) | Desktop ⌘N resolved against partial space list while features load; fixed in #807. Before `/v1/features` resolves, ⌘N numbers spaces from `FEATURES_OFF`, so ⌘3 opens Files. As first filed, this said web ⌘1 does nothing on a directly loaded Settings or Mail page. That was wrong: on web, ⌘1–9 are deliberately left to the browser (`isBrowserKey` in `apps/web/src/keyboard/keybindings.ts`), and the fuzz's ⌘N step was vacuous | #807 |
| BD-013 | RX-11 (D0 contract) | P1 | L5 + L0, fixed by L2 | Approve on the "Agent run needs you" DM was a person-run `Call` of the ask's stored `messages_send`, so it skipped `Asks.decide` (no expiry check, no `Answered` event, the run stayed `needs_input`) and a later web approval sent the message twice. It now calls `asks_decide {askId, decision:"approved"}`; the red-team probes in `run-ask-approve.test.ts` run as `test` (3/0) | #794 |
| BD-001 | — (baseline) | P1 | coordinator | The chat operation-journal integration test timed out at 30 s (pre-existing at `e5f85ef`): its 30-day `TestClock.adjust` replayed ~43,200 of the Keyring's one-minute sweeps | #750 |
| BD-002 | — (baseline) | P2 | L7 | `bun run check` failed on the `brain` tip (`docs/strategy/avazal-plan.html` unformatted), and `bun run fix` in every pre-commit hook dirtied it | #744 |
| BD-004 | — (baseline) | P3 | all lanes | Full `bun run typecheck` OOMs in `@avazal/server` at Node's default 2 GB heap (exit 137); use `NODE_OPTIONS=--max-old-space-size=6144 bun run typecheck --concurrency=2` | workaround (coordinator broadcast) |
| BD-005 | — (C1 regression) | P1 | L0 | On `brain-c1`, `notices.send` stored its subject as an `Avazal` ref, but `SentNotices.between` kept only `ChatRef` subjects, so no new notice reached the recipient's inbox | #753 |
| BD-006 | — (C1 regression) | P1 | L0 | On `brain-c1`, migration `0107_brain.sql` created `chat_tracking`, but the chat-tables security test's `CHAT_TABLES` didn't list it | #753 |
| BD-007 | — (C1, withdrawn) | — | L5 | Not a product defect. On `brain-c1`, e2e `65-ambient-pill` found no pill because the spec still POSTs the old trigger body shape, which C1 rejects | stale spec, updated in L5's #755 |
| BD-008 | — (C1 regression) | P1 | L0 | On `brain-c1`, the `agent_runs` billing feature added a usage row that `autumn-billing.test.ts` didn't expect, so `bun run test` and every pre-commit hook stacked on C1 failed | #753 |
| BD-009 | — (gate integrity) | P1 | L7 | turbo's `test` task had no upstream dependency, so `bun run test` and every pre-commit hook replayed cached passes for packages whose imported packages had changed | #758 |
| BD-010 | LK-01 | P0 (leak class; never on `brain`) | L6 | `approvalsFor` always put the source thread in `places`, so whenever any route was an effective post, `messages_send` was pre-approved into the source, including a shared customer thread for a connected agent | #764 (62e263b); LK-01 probe #773 |
| BD-012 | — (gate spec matrix; baseline) | P1 | L7 | With the Slack fake on, `15-settings-auth:66` and `28-onboarding:51` assumed no Slack gate, and `28-slack-first-onboarding:62` asserted no Gmail fallback on "Connect your Slack", so the §0 "not dark" gate couldn't pass in either Slack mode | #772 |
| BD-011 | — (TV schema filter; baseline) | P1 | L4 | A team trigger matched DMs: `prefilter` and `matchLabel` never checked scope against private places, so a team rule with no `where`, or with `where IsNot #x`, fired on the owner's DMs. Still on `main`, which is left untouched | #770 (8797591) |
| BD-073 | RA-03 (e2e, production mode) | P2 | L7f | `74-request-access:99` waited for the "Use test org" button on the signed-out landing before signing up, but `landing.tsx` renders `UseTestOrgButton` only when `import.meta.env.DEV`, so a production build never has it and the wait timed out after 10 s on every run. The failure snapshot shows the landing with only its heading, "Request access" and "Download for macOS". Spec 74 and the landing are unchanged since be31d192, so it fails there too. The button only signalled that the landing had loaded; `?via` and `?from` are read from the URL when the form submits. The spec now waits on the landing's `h1`, and the stored-referral assertions are unchanged. Production mode: 3 passed (2 screenshot cases skip without `REQUEST_ACCESS_SHOTS`), three times; dev mode the same | #990 |

### BD-001 · baseline · P1 · coordinator

Found: H0.6 on brain @ fd1448b (pre-existing; reported by L2 on e5f85ef5d, reproduced by L7)
Repro: `NODE_OPTIONS=--max-old-space-size=6144 bun run test:integration packages/chat`
Test: `packages/chat/tests/operations.integration.test.ts` › "operation journal persists encrypted results, excludes duplicate dispatch and isolates accounts"

Expected: the group passes.
Actual: 79 pass, 1 fail. The test times out, and the leak check then finds the timed-out test's database (`test resources left behind: 1`).

```
(fail) operation journal persists encrypted results, excludes duplicate dispatch and isolates accounts [30000.01ms]
  ^ this test timed out after 30000ms.
 79 pass
 1 fail
Ran 80 tests across 22 files. [68.97s]
integration failures: packages/chat leaks
```

No lane owns the file. Options for the coordinator: a quarantine line in `scripts/e2e/quarantine.txt` plus this P1 until it's fixed (recommended, so the lanes' gates go green), or assign the fix.

Cause: the test builds `ChatTestLive` (and so `KeyringLive`) under the TestClock, and `KeyringLive` forks `cache.sweep` + `accounting.flushAll` on `Schedule.spaced(1 minute)`. The final expiry check ran `TestClock.adjust(OPERATION_RETENTION_MS + 1)`, which wakes that sweeper once per simulated minute, about 43,200 times in a row, so the test never got to its last assertion within 30 s. Raising bun's `--timeout` doesn't help because `it.effect` caps each test at 30 s. With `SWEEP_EVERY` set to a day as an experiment, the same test passed in 0.94 s. The journal code is fine.

Fix: the test sets the TestClock to 2026-01-01 before building the layer, and checks expiry with an id started `OPERATION_RETENTION_MS + 1` before now instead of advancing the clock 30 days. That hits the same `isCurrent` bound, because the journal checks the id's start time before any lookup. The file now runs in ~1.2 s. With the fix reverted it times out again. With the retention lower bound removed from `isCurrent`, the new assertion fails (`Expected: "Left"`, `Received: "Right"`).

Watch for this elsewhere: any test that provides `CryptoMemoryKmsLive`/`KeyringLive` under `it.effect` and then moves the TestClock by days pays one sweep per simulated minute.

### BD-005 · C1 regression · P1 · L0

Found: H1.0 on `brain-c1` @ 0b67b80, W0a (reported by L3, reproduced by L7). `brain` @ 7d3f16b passes, 25 of 25, because C1 isn't merged yet.
Repro: `git checkout brain-c1 && NODE_OPTIONS=--max-old-space-size=6144 bun run test:integration packages/ambient`
Test: `packages/ambient/tests/ambient-effects.integration.test.ts:334` › "notices.send reaches the recipient from a template, stops at the budget, and undo withdraws it" (already failing on C1)

Expected: after `effects.notify(owner, { template: "needs_you" })`, `sent.between(mayaSession, …)` returns `[["Needs you", "From Avazal", "agent"]]`.
Actual: `[]`. 24 pass, 1 fail; `integration failures: packages/ambient`.

Cause: W0a changed `Notify` to `{ subject: ObjectRef }`. `AmbientEffects.notify` (`packages/ambient/src/services/ambient-effects.ts`) builds the subject with `messageObject(chatMessage(input))`, which returns `{ _tag: "Avazal", id, message, thread }`. `SentNotices.between` (`packages/ambient/src/services/sent-notices.ts`) keeps only `effect.subject._tag === "ChatRef"`. Only legacy rows still show, because they decode to `ChatRef`. Also, `Notify`'s legacy `encode` refuses anything but a `ChatRef` with a message, so writing these rows through the union encoder fails too. Fix on one side: `notify` writes a `ChatRef { conversation, message, thread: null }`, or `between` reads both through `messageOf`.

Still present on the re-tagged `brain-c1` @ 9d88e05: `SentNotices.between` keeps only `ChatRef` subjects at `packages/ambient/src/services/sent-notices.ts:48`.

Fixed in: #753 (merged as 1614b54 at H2.0). The legacy `Notify` transform now decodes to the `Avazal` ref, and `SentNotices.between` reads every subject through `messageOf`. Verified by the steward's gate on #753's head b17712c: `test:integration packages/ambient` 26 pass, 0 fail, 0 leaked resources.

### BD-006 · C1 regression · P1 · L0

Found: H1.1 on `brain-c1` @ 0b67b80 (reported by L2), reproduced by L7 on the re-tagged `brain-c1` @ 9d88e05. `brain` @ 0a45d56 passes, because C1 isn't merged yet.
Repro: `git checkout brain-c1 && NODE_OPTIONS=--max-old-space-size=6144 bun run test:integration packages/chat`
Test: `packages/chat/tests/security/chat-tables.integration.test.ts:120` › "the migration creates every chat table" (already failing on C1)

Expected: the table list from the migrated schema equals `CHAT_TABLES`.
Actual: the schema also has `chat_tracking`. 79 pass, 1 fail; `integration failures: packages/chat`.

```
+   "chat_tracking",
(fail) chat tables > the migration creates every chat table [2.90ms]
 79 pass
 1 fail
Ran 80 tests across 22 files. [38.71s]
integration failures: packages/chat
```

Fix: add `chat_tracking` to `CHAT_TABLES`, and check that the same test's per-table organization isolation cases (line 250, which filter `CHAT_TABLES`) now cover it.

On 9d88e05, the BD-001 timeout and the `leaks` step failure L2 saw on 0b67b80 don't recur. The run takes 38.7 s with only this test failing. L2 also reported that 0b67b80 conflicted with #747 in `apps/server/src/routes/api.ts` and `feature-access.ts`. `git merge-tree origin/brain brain-c1` at 9d88e05 is clean, so the re-tag resolves that.

Fixed in: #753 (merged as 1614b54 at H2.0). `chat_tracking` is in `CHAT_TABLES`, and the per-table organization isolation cases have an insert fixture for it. Verified by the steward's gate on b17712c: `test:integration packages/chat` 80 pass, 0 fail, and `test:integration apps/server` 281 pass, 0 fail, both with 0 leaked resources.

### BD-007 · C1 · withdrawn · L5

Withdrawn at H1.4 by L5, the reporter. Cause, per L6: `65-ambient-pill` still POSTs the old trigger body shape, which C1 correctly rejects, so no trigger is saved and no pill appears. The spec is stale; C1's code is fine. L5's #755 updates the spec. L7 will confirm the spec passes on C1 at E2a.

Found: H1.2 on `brain-c1` @ 0b67b80, reported by L5 (reproduced twice on bare C1). The same spec passes 2/2 on `brain` @ 7d3f16b.
Repro: on `brain-c1`, `bun run test:e2e 65-ambient-pill`
Test: `65-ambient-pill` › "a trigger run shows a pill that moves running → done → failed live", line 158

Expected: one pill for the trigger run, moving running → done → failed live.
Actual: the pill locator count is 0.


### BD-008 · C1 regression · P1 · L0

Found: H1.3 on `brain-c1` @ 9d88e05 (reported by L2, reproduced by L7). `brain` @ 0a45d56 isn't affected, because C1 isn't merged yet.
Repro: `git checkout brain-c1 && cd packages/billing && bun test tests/autumn-billing.test.ts`
Test: `packages/billing/tests/autumn-billing.test.ts:27` › "accountOf › reads the active plan, counts unlimited features from event totals and limited ones from their balance" and `:38` › "accountOf › shows no plan and zero usage for a customer Autumn knows nothing about yet" (already failing on C1)

Expected: the usage rows equal the test's feature list.
Actual: both get an extra `agent_runs` row. 3 pass, 2 fail.

```
+       "feature": "agent_runs",
(fail) accountOf > reads the active plan, counts unlimited features from event totals and limited ones from their balance [0.97ms]
(fail) accountOf > shows no plan and zero usage for a customer Autumn knows nothing about yet [0.06ms]
 3 pass
 2 fail
Ran 5 tests across 1 file. [216.00ms]
```

Fix: add the `agent_runs` row to both expectations, or keep it out of `accountOf` if it shouldn't show yet. This is a unit test, so it blocks the pre-commit hook for every branch stacked on C1, not only the integration tier.

Fixed in: #753 (merged as 1614b54 at H2.0). `USAGE_FEATURES` is limited to emails, classifications and drafts. `agent_runs` stays in `UsageFeature`/`Entitlement`, so `accountOf` adds no row. Verified by the steward's gate on b17712c: `bun run test` 31/31 with the dependency-aware test task from #758.

### BD-009 · gate integrity · P1 · L7

Found: H1.3 on brain by the merge steward (swarm evidence sc_ad41cf82d33eb73cdc7fc610ecf0b9301670965da2b5d328ae80bd1f73edeac4). Fixed by L7 in `turbo.json` (#758), with turbo 2.9.16.
Repro: warm the cache with `bun run test`, append a line to `packages/billing/src/ports/billing.ts`, then run `bunx turbo run test --output-logs=hash-only`.

Expected: every package that depends on `@avazal/billing` (`ai`, `auth`, `gmail`, `mail`, `server` and their dependents) is a cache miss.
Actual: only `@avazal/billing#test` re-ran; 29 of 31 tasks replayed cached passes, so a change that breaks a dependent package's tests passed the gate.

Fix: turbo's transit-node pattern. `transit` has `dependsOn: ["^transit"]` and no script, so it runs nothing but carries every upstream package's hash. `test` (and `@avazal/crypto#test`) depend on `transit`, not on `^test`, so tests still run in parallel. After the fix the same probe gives 14 cache misses (billing plus the 13 packages that import it directly or transitively), 16 hits for unrelated packages, and the `crypto` bypass. The merge steward can drop `--force` once this merges.

### BD-010 · LK-01 · P0 (leak class) · L6 · fixed in #764

Found: H2.2 by R2's E1 review of #764 (A3 pure, head 30d4ba4), filed by L7 at the coordinator's request. The code isn't on `brain`: `packages/ambient/src/domain/triggers/routes.ts` arrives with #764. So this triggers no §8 freeze, but #764 can't merge until it's fixed.
Repro (R2's probes on 30d4ba4, not committed): call `approvalsFor(trigger, fire, rosters)` with
- **A.** a connected agent, source `#support` with `shared: "external"`, routes `Thread{post}` + `Channel{#eng private ⊆ #support, post}`;
- **B.** the Avazal agent, `Thread{draft}` + `Channel{#eng, post}`;
- **C.** a connected agent, a source `group` holding a member of `T_cust`, and only `Channel{#eng, post}`.
Test: a `routes.property.test.ts` invariant (#764): every entry in `places` is a `Channel` destination whose effect is `post`, or the source when the Thread effect is `post`; with a non-Avazal agent, no shared id is ever in `places`.

Expected (TV "Posting through RunGate", leak rules): a connected agent never gets a shared destination pre-approved, and with `Thread{draft}` the agent may call only `messages_draft` in the source.
Actual: A gives effects `["ask","post"]`, `places: ["chcv_support","chcv_eng"]`, `preapproved: ["messages_send"]`. `RunGate.authorize` skips `asks.unlocks` for a pre-approved op inside `places`, so the connected agent can post into the shared customer thread without asking (LK-01). C does the same with no Thread route at all. B puts the source in `places` with send pre-approved, despite the draft-only Thread route.

Cause: `routes.ts:235-236` builds `places` as the source plus every effective `Channel` post, following TV's wording "places lists the source thread and each effective Channel{post}". That wording is ambiguous, and the coordinator is clarifying the spec line. The leak rules in the same section settle which reading is correct.

Fix (L6, in #764): add the source to `places` only when the Thread route's effect is `post`. The run still has to read its source, so keep it readable through `reads` (or a separate read scope). The `agent_runs.{preapproved, places, reads}` columns are enough, so no contract change is needed.

Follow-up: once #764 merges, L7 runs an LK-01 break-it probe against `brain`: a shared #support source with a connected agent and an internal `Channel{post}`, asserting `messages_send` into the source is `AskFirst`.

Fixed in: #764, merged to `brain` as 62e263b. The source is in `places` only when the Thread route posts. L7's LK-01 probe (#773, `packages/ambient/tests/redteam/lk-01-shared-source.test.ts`) runs A, B and C on 62e263b: 3 pass, and all 3 fail when the pre-fix `places` is restored.

### BD-011 · TV schema filter (baseline) · P1 · L4 · fixed in #770

Found: H2.3 on brain @ 4bb3740 by L7's rolling red team (round 1, against #753's trigger contracts). It's pre-existing: `main` @ 3f72696 has the same `readsPrivatePlace` guard and the same owner-less `labels.candidates` call in `ambient-classifier.ts:135`.
Repro: `cd packages/ambient && bun test tests/redteam/team-trigger-dms.test.ts` (flip `test.failing` to `test` to see the failures)
Test: `packages/ambient/tests/redteam/team-trigger-dms.test.ts` › "prefilter drops a team trigger with no where condition for a DM", "… with where IsNot a channel …", and the same two for `matchLabel` (`test.failing`); the control "a personal trigger still matches its owner's DM" passes

Expected (TV "Schema filters"; `TriggerDraft`'s own message "A team trigger can't watch DMs or email."): a `team` trigger never matches a message in a private place.
Actual: both team triggers come back from `prefilter` and `matchLabel` for a DM (`chatFacts({ direct: true })`, where = `[chcv_dm, @dms]`). 1 pass, 4 fail:

```
(fail) red team BD-011: a team trigger never watches DMs > prefilter drops a team trigger with no where condition for a DM
(fail) red team BD-011: a team trigger never watches DMs > prefilter drops a team trigger with where IsNot a channel for a DM
(fail) red team BD-011: a team trigger never watches DMs > matchLabel drops a team trigger with no where condition for a DM
(fail) red team BD-011: a team trigger never watches DMs > matchLabel drops a team trigger with where IsNot a channel for a DM
 1 pass
 4 fail
```

Cause: the guard exists only at save time, and only for `where Is [@dms|@email]` (`packages/schema/src/ambient/triggers/trigger.ts`, `readsPrivatePlace`). Mail is safe because `classify.ts:109` passes `ownerUserId`, which limits candidates to personal triggers. The chat path (`ambient-classifier.ts:135`) passes no owner, so every enabled team trigger is a candidate for a DM, and `holds` treats a field with no condition as matching. Dispatch then reads the message as the owner (`trigger-dispatch.ts`), so a DM the owner can read (their own) starts a run. `Triggers.runs` lists every team trigger's runs to all members (`listForTriggers`), with the run's `title`, `source` and `externalUrl`.

Why P1, not P0: only DMs the trigger's owner (an admin) can read fire it, and what other members see is the run view, not the DM text. It's still wrong behaviour on a main flow, and it breaks the guarantee in the trigger's own error message.

Fix (L4): in `prefilter` and `matchLabel` (`packages/ambient/src/domain/triggers/match.ts`), drop a `team` trigger whenever `facts.where` holds a `PRIVATE_PLACES` key. Reuse `PRIVATE_PLACES` rather than adding a second list. Then flip the four `test.failing` to `test`.

Fixed in: #770, merged to `brain` as 8797591. `match.ts` drops a team trigger in any private place through one `isPrivatePlace` predicate shared with the save-time guard, and the four probes in `team-trigger-dms.test.ts` are now plain `test`. `main` still has the defect and is left untouched.

### BD-012 · gate spec matrix (baseline) · P1 · L7 · fixed in #772

Found: H2.5, reported by L5 on #757 @ a823753 and #762. L7 reproduced it on brain @ 4bb3740, so neither PR causes it. `slack-step.tsx` has rendered the Gmail fallback since at least #550, the oldest commit in this checkout.
Repro: `E2E_SLACK_PORT=47311 bun run test:e2e 01-sign-in 15-settings-auth 28-onboarding 28-slack-first-onboarding` gives 9 pass and 3 fail. `env -u E2E_SLACK_PORT bun run test:e2e 15-settings-auth 28-onboarding 28-slack-first-onboarding` gives 14 pass, with `28-slack-first-onboarding` skipped (`needs the Slack fake`).
Test: the three gate specs below, which fail as committed (no `test.failing`; they're existing specs)

```
✘ 15-settings-auth.spec.ts:66 › A session that lost its workspace still lists the member on Members
    getByRole('combobox', { name: 'Role' }) not found (page is "Connect your Slack")
✘ 28-onboarding.spec.ts:51 › a fresh account opens on mail home with one way forward: Connect Gmail
    locator('[data-design=sidebar]') not found
✘ 28-slack-first-onboarding.spec.ts:62 › a fresh account opens on Connect your Slack, wherever it lands
    getByRole('button', { name: 'Connect Gmail' }) expected 0, received 1
```

Expected (plan §0): the final gate runs `01-sign-in`, `15-settings-auth`, `28-onboarding` and `28-slack-first-onboarding` together and all of them pass.
Actual: the specs disagree about the same screen. With Slack configured, `apps/web/src/components/onboarding/slack-step.tsx` gates every fresh account and offers the Gmail fallback (lines 52–59). `28-slack-first` says that screen has no Gmail button. `15:66` and `28-onboarding:51` don't skip under the fake, yet they assume no Slack gate. `28-slack-first` only runs under the fake.

Fix (#772, L7; the coordinator ruled the Gmail fallback is shipped behaviour, added in #361): `28-slack-first-onboarding:62` now expects "No Slack? Start with Gmail." and one Connect Gmail button. Under the fake, `15:66` passes the Slack step the way a user does: it asserts "Connect your Slack", runs Connect Gmail through the Google fake, waits for mail home, then checks Members with the same Owner role assertion. `28-onboarding` pins `/v1/chat/providers` to `connectable: []` for the whole spec, the same route its "with Slack configured" block already used for `["slack"]`, so its no-Slack scenario is independent of the stack. No `test.skip` was added.
After: with `E2E_SLACK_PORT=47311` the four specs give 21 passed; without it they give 16 passed and 5 skipped (`28-slack-first-onboarding`, which needs the fake).

### BD-013 · RX-11 (D0 contract) · P1 · L5 + L0 · fixed in #794 (L2)

Found: H3.0 on brain @ 3547c9e, reported by L2 from the D0 contract. It's in the spec and the fixture only; no Slack interaction handler on `brain` runs it yet.
Repro: `cd packages/slack && bun test tests/redteam/run-ask-approve.test.ts` (flip `test.failing` to `test` to see the failures)
Test: `packages/slack/tests/redteam/run-ask-approve.test.ts` › "Approve calls asks_decide with the ask id, not the stored action" and "asks_decide is a catalog operation" (`test.failing`); the control "Deny already decides the same ask" passes

```
(fail) red team BD-013: Approve on a run's ask decides the ask > Approve calls asks_decide with the ask id, not the stored action
-     "tool": "asks_decide",
+     "tool": "messages_send",
(fail) red team BD-013: Approve on a run's ask decides the ask > asks_decide is a catalog operation
Expected: true
Received: false
 1 pass
 2 fail
```

Expected (RX-11; `Asks.decide` in `packages/agents/src/services/asks.ts`): approving a run's ask decides that ask. An expired ask answers "That ask expired", the run gets an `Answered` event and returns to `working`, and `RunGate` lets the agent's own call through once (`Asks.unlocks`).
Actual: `docs/design/slack-app-spec.md` ("Agent run needs you" row) and `packages/slack/fixtures/blocks/dm-run-needs-you.json` make Approve a `Call` of the stored `AskAction` (`messages_send {conversationId, threadRootId, content}`), run as the person. That bypasses every step of `Asks.decide`, so Approve works after expiry and RX-11 can't hold. The run waits on an ask that never closes. Because `AskInput.action` says "Once approved, call that tool with this input", approving the same ask later in the web app makes the agent send the message again.

Why P1, not P0: nothing on `brain` runs the button yet. Once S2 wires the fixture as specified, it becomes a double post (P0).

Fix (proposed by L2; the coordinator is deciding): Approve becomes `asks_decide {askId, decision: "approved"}`, the same operation Deny already uses, and `asks_decide` joins the catalog over `POST /v1/agents/asks/:askId` (the spec's Gaps already lists it for Deny). Then flip the two `test.failing` to `test`.

### BD-014 · SP-20 · P1 · L1 + L2 (coordinator to confirm)

Found: H3.3, reported by L5 from `75-shared-list` SP-20 on `brain-l5/s9a-pages`, which fails every run. That branch isn't pushed and `brain`'s `SharedListsApi.tasks` is still a stub, so L7 checked the list read itself on brain @ 8797591. It blocks SP-20.
Repro: `cd packages/slack && bun test tests/redteam/large-list-items.test.ts` (flip `test.failing` to `test` to see the failure)
Test: `packages/slack/tests/redteam/large-list-items.test.ts` › "a list with 1,100 open items returns all 1,100" (`test.failing`)

```
(fail) red team BD-014: a large Slack list loads every item > a list with 1,100 open items returns all 1,100
Expected: 1100
Received: 1000
 0 pass
 1 fail
```

Expected: a member who can see a Slack list sees all of its items, on the shared page and wherever `ChatSurfaces.tasks` reads it.
Actual, two causes in `packages/slack/src/provider/reads/slack-list-reads.ts`:
- **Rate limit (L5's repro).** `listItems` pages open and archived items through `cursorPages`, one 100-item page per `slackLists.items.list` call, on the tier-2 bucket (`tiers.ts`: burst 3, interval 3 s). Each call reserves the next slot in the workspace's shared `chat_rate_budget` row, and `wire.ts` lets a call wait at most `MAX_BUDGET_WAIT` (10 s). A lone list reading alone waits about 3 s a page and never fails, so the failure needs other tier-2 calls on the same workspace bucket, or a 429 penalty, during the read. With about 500 items there are 6 or more sequential pages, so one late reservation fails the whole read as `RateLimited`, which the web shows as "Slack is busy". L7 couldn't confirm which competing traffic L5's run had.
- **Silent cap (proven above).** `Stream.take(ITEM_PAGES)` with `ITEM_PAGES = 10` returns the first 1,000 open items and drops the rest, with nothing telling the reader the list is cut.

Why P1: a main flow (SP-20 shared list) fails for any large list, and lists over 1,000 items read short everywhere.

False-empty case (reported by L1, fixed): at `3b8728e5c..b2d307a3b`, `GET /v1/shared/lists/:fileId/tasks` for a connected member fell back to synced rows after 500 ms even when the list had never been snapshotted, so a 2,000-item list answered 200 with an empty list ("No items yet"). Fixed in #766 at 66417f409: the fallback is used only when synced rows exist, otherwise the route waits for the live read. The integration test "SP-20 a connected member waits for Slack rather than seeing an empty list that was never synced" goes red on revert. Still open here: the 1 s first-row target for a never-synced 2,000-row list, since the live read still hits the tier-2 budget (about 7 sequential pages) and the 1,000 cap. That needs a background full list snapshot in chat-sync or a paged `TaskSource`, which is L0 contract work. L5 keeps SP-20 as `test.fail`.

**Decision (coordinator, 09:32Z):** SP-20 stays a documented expected failure (`test.fail` in `75-shared-list`, owner L1) on brain tonight. No contract work now.

**Done in #766 (L1):** a connected member's slow live read (over 500 ms) falls back to synced rows when there are some, so SP-20's API part is met for snapshotted lists. Edits keyed by synced field ids map by role to the list's Slack columns and answer with the same keys (SP-02). A list that was never synced waits for Slack instead of showing as empty.

**Follow-up (owners L0 contract, L1 route, L2 reads), pick one:**
1. *Background full snapshot.* chat-sync (`TaskSnapshots.refresh`) snapshots every list a connected conversation hosts when it's first seen, not only after an edit, and records a per-list `snapshotted_at` (migration). The shared route then serves synced rows first for members, shows freshness, and refreshes live in the background. No API shape change; the first row comes from Postgres within 1 s.
2. *Paged `TaskSource`.* Add `nextCursor` to `TaskSource` (packages/schema/src/tasks, L0) and a `cursor` query on `GET /v1/shared/lists/:fileId/tasks` and the chat list route. The server returns the first 100-item page live, and the web appends pages through the windowed table. This also removes the silent 1,000 cap.

Either way, L2 replaces `Stream.take(ITEM_PAGES)` with a read that finishes or reports it was cut. The recommended default is (1), because it keeps the contract and also serves OpenID-only members.

**Done when:** `75-shared-list` SP-20 runs as `test`, and `packages/slack/tests/redteam/large-list-items.test.ts` runs as `test`.

Related note from L5 (not a defect): `TaskTable` skeleton rows carry `data-design="todo-row"` with ids `placeholder-N`, so an e2e that times "first row" with that selector measures skeletons. Use `:not([data-row^="placeholder-"])`.

### BD-015 · baseline e2e · P2 · coordinator to assign

Found: H3.3. The merge steward reported it on brain @ 8797591 without #772, and L7 reproduced it on `main` @ 3f72696, so it predates tonight's work.
Repro: `bun run test:e2e 15-gmail-inbox`
Test: `apps/web/e2e/specs/15-gmail-inbox.spec.ts:96` › "the first import sorts a question into Needs reply, a note into Other and a newsletter into Updates"

```
Error: expect(locator).toBeVisible() failed
Locator: locator('ul[data-view="tab:needs_reply"]')
Error: element(s) not found
Timeout 30000ms exceeded while waiting on the predicate
```

Expected: after the first import, the question lands in Needs reply, the note in Other and the newsletter in Updates.
Actual: the page snapshot shows "Needs reply 0" and the empty state "This tab fills in as each thread is sorted". The list never renders, so the imported threads aren't sorted within 30 s. The cause isn't established yet: sorting may not run in the hermetic stack, or it may run too slowly.

### BD-016 · baseline e2e · P2 · coordinator to assign

Found: H3.3. The merge steward reported it on brain @ 8797591 without #772, and L7 reproduced it on `main` @ 3f72696, so it predates tonight's work.
Repro: `bun run test:e2e 15-thread-attachments`
Test: `apps/web/e2e/specs/15-thread-attachments.spec.ts:20` › "a reply keeps its attachment across reload, sends it, and the sent copy downloads"

```
Error: locator.click: Test timeout of 60000ms exceeded.
  - waiting for getByRole('dialog').getByRole('button', { name: 'Send anyway' })
> 64 |     .click();
```

Expected: the reply with `agenda.txt` sends, and the sent copy downloads.
Actual: the attachment survives the reload. After Send, the spec waits for a "Send anyway" dialog button that never appears. No mail-send confirm with that label exists in `apps/web/src` on `brain` or `main`; the only "Send anyway" is the invite card's conflict button. Either the spec is stale, in which case the dialog step should go, or a send confirm was removed. The mail composer owner should say which.

### BD-017 · baseline e2e (stale spec) · P2 · L2 (coordinator to confirm)

Found: E2a on brain @ bdda083, failing twice in a row with the Slack fake on. Without `E2E_SLACK_PORT` the whole spec skips, which is why earlier subset runs never caught it.
Repro: `E2E_SLACK_PORT=47311 bun run test:e2e 40-slack-agent-runs`
Test: `apps/web/e2e/specs/40-slack-agent-runs.spec.ts:210` › "a keyless agent's Slack thread is mirrored and follow-ups go back to Slack"

```
Error: expect(locator).toBeVisible() failed
Locator: getByText('Mirrored from this thread. Messages you send here are posted there as you, mentioning Claude.')
Error: element(s) not found
> 231 |   ).toBeVisible();
```

Expected: the run pane shows the mirrored-thread note.
Actual: it does. The trace's DOM snapshot has "…posted there as you, mentioning Claude Code." from `slack-binding.tsx`, which takes the name from `HARNESS_INFO.claude.name`, renamed to "Claude Code" in #637. Exact `getByText` doesn't match the shorter string. Fix: change line 229 of the spec to "mentioning Claude Code." The other four tests in the spec pass on brain. On `main` 3f72696 the spec fails earlier, at `:98`, where the run card never links, which brain has since fixed.

## Template

```
### BD-<nnn> · <case id> · P<n> · <owner lane>

Found: H<h> on brain @ <sha>, PR #<n> (<unit>)
Repro: <command>
Test: <path>::<name> (test.failing)

Expected: <from the spec or §5 row>
Actual: <what happened>

<failure output tail>

Fixed in: #<n> · verified by <command>
```
