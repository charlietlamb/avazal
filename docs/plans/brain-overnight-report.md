# Brain overnight report

Kept current by L7 on every merge into `brain` (plan §8). The coordinator turns it into the owner's morning report. H0 = 2026-11-28T23:45Z.

brain @ ea3eaafe5 (after #853) · final PR — (not opened yet)

L7d rebuilt the unit tables on ea3eaafe5 from `git log origin/brain` and `gh pr list --base brain --state all`. Every PR merged through the steward's §1 gate. Where Checks says "§1 gate", the counts are in that PR's body and L7 didn't re-run them.

## Landed

| Unit | Wave | PR | Merged as | Lane | Merged at (H) | Checks | Notes |
|---|---|---|---|---|---|---|---|
| Format fix (BD-002) | W0 | #744 | fd1448b52 | L7 | H0.5 | check, typecheck, knip, test | unblocks every lane's `bun run check` |
| D0 docs | W0 | #745 | 2d591ba6c | L5 | H0.5 | check, typecheck, knip, test | 23 Block Kit fixtures; red-teamed against Slack's limits, 0 breaches |
| Property harness (L7) | W0 | #746 | fcbe0ccab | L7 | H0.6 | check, typecheck 32/32, knip, test 31/31, `FC_RUNS=10000` 24 pass | `assertProperty`, rosters, leak scanner, fuzz session engine, defect log |
| L7 red team D0 | W0 | #748 | eed475b20 | L7 | H0.8 | check, typecheck, knip, test 31/31 | Block Kit limits test over every fixture |
| A0.2 + run-key | W0 | #747 | 1111119a0 | L1 | H0.8 | check, typecheck 32/32, knip, test, `test:integration apps/server` | red-teamed (PD-07, AK-02 binding, SP-11 guest): no defect |
| D0 fixture fixes | W0 | #749 | 7d3f16b02 | L5 | H0.8 | check, typecheck, knip, test | Block Kit limits test re-run on the new fixtures: 25/25 |
| BD-001 fix | W0 | #750 | 40d07a99d | fix thread | H1.0 | check, typecheck, knip, test, `test:integration packages/chat` | the operation-journal test no longer replays ~43,200 Keyring sweeps |
| L7 defect log | W0 | #752 | 0a45d5654 | L7 | H1.1 | check | files BD-005 |
| L7 defect log | W0 | #756 | ea5757bd5 | L7 | H1.4 | check | files BD-006 and BD-008; withdraws BD-007 |
| Dependency-aware `test` (BD-009) | W0 | #758 | ae8dec56e | L7 | H1.5 | check, typecheck, knip, test | `test` depends on a `transit` node, so changing a package re-runs its dependents' tests |
| W0a contracts (C1) | W0 | #753 | 1614b5455 | L0 | H2.0 | check, typecheck 32/32, knip, `test` 31/31, `test:integration` ambient 26/26, chat 80/80, apps/server 281/281, 0 leaks | frozen contracts, stubs, exports and migration `0107_brain.sql`; closes BD-005, BD-006, BD-008 |
| A2 pure | W0 | #751 | 4bb37402d | L4 | H2.1 | check, typecheck, knip, test | schedule slots, DST tables and the Cron fall-back guard (SC-01–SC-08) |
| A1 | W1 | #759 | 796fd5327 | L4 | H2.3 | §1 gate | trigger storage union, `TriggerDispatch` split, `admit`, `trigger_paused` notices |
| L7 defect log | W0 | #768 | 3ca196d5d | L7 | H2.3 | check | closes BD-005, BD-006, BD-008 |
| S1 | W0 | #761 | b697bb902 | L2 | H2.5 | §1 gate | bot surfaces, bot scopes, `BOT_EVENTS`, manifests |
| When pill UI (A0 web) | W0 | #760 | 0d3666e68 | L6 | H2.7 | §1 gate | Triggers gate, off and empty states, When pill schedule UI |
| A3 pure | W1 | #764 | 62e263bd8 | L6 | H2.7 | §1 gate | `routes.ts` visibility and approvals, route pills; fixes BD-010 |
| J1 | W0 | #754 | 074a95da8 | L3 | H2.8 | §1 gate | Jev policy, edit relabel, answers links, ambient suite |
| L7 red team r1 | W1 | #769 | 3547c9e7c | L7 | H3.0 | check, test | files BD-011 (`test.failing`) |
| BD-011 fix | W1 | #770 | 8797591cf | L4 | H3.4 | §1 gate | team triggers never match DMs, group DMs or email |
| BD-012 fix | W1 | #772 | 7ae67b172 | L7 | H3.7 | sign-in specs: 21 pass with the fake; 16 pass and 5 skip without | onboarding gate specs pass in both Slack modes |
| S4 web | W1 | #755 | 4cb7747ad | L5 | H4.7 | §1 gate | Settings → Slack reactions and verbs, urgent row, Slack DM column; BD-007 spec fix |
| W0b (S0 plumbing) | W0 | #767 | 73b7796af | L0 | H5.1 | §1 gate | `FeatureAccess`, Owed claim route, `AmbientJob` dispatcher, `IngestAnnouncements`, `RunSettled` |
| Owed web (D1) | W2 | #763 | fae905fdf | L5 | H5.4 | §1 gate | Yours and Customers waiting; Claim, Done, Snooze, Not mine, Not an ask |
| A2 | W2 | #765 | 6484128c5 | L4 | H9.6 | §1 gate | slot claims, ticker, Due dispatch, zone reschedule |
| L7 break-it LK-01 | W2 | #773 | 6fdf77f49 | L7 | H9.7 | check, test | BD-010 probe on `brain` |
| Spec 82 menu fix | W2 | #776 | f26c02397 | L6 | H9.8 | §1 gate | the route menu locator is scoped to the open menu |
| D0: drop Try again | W2 | #788 | 232a5d4d2 | L5 | H9.8 | check | `runs_retry` is gone from the run-failed DM |
| Contract §2 #20 amendment | W2 | #790 | 08ff1d3e1 | L0 | H9.8 | check | L1's `SharedViewer` viewer union |
| S8 backend | W1 | #757 | bdda08329 | L1 | H10.1 | §1 gate | request access, `PendingAuthentication`, `AccessApprovals`, hermetic Autumn |
| S8 form | W1 | #762 | 656a3676b | L5 | H11.0 | §1 gate | request access on the waitlist page |
| S9a backend | W2 | #766 | f5393fd88 | L1 | H11.2 | §1 gate | `GET /v1/shared/:id`, Continue with Slack, team join |
| S1 E0-9 table limits | W2 | #789 | d337a7b8f | L2 | H11.4 | §1 gate | `data_table` equal rows, 20,000-character cap |
| L7 defect log | W2 | #775 | 51425c36d | L7 | H11.4 | check, test | files BD-013 |
| S6a | W2 | #780 | f579e2a85 | L3 | H11.5 | §1 gate; tracking-reply eval unscored: no model keys | `TrackingReply` drafter, `ChatDrafts.offer`, tracking-reply eval suite |
| A4 backend | W3 | #774 | 9fe43190a | L4 | H11.8 | §1 gate | trigger tools, agent rules saved off, `set_enabled`, `run_now` |
| A4 web | W3 | #778 | d965056f5 | L6 | H11.8 | §1 gate | a suggested rule reads Suggested and turns on from its row |
| When pill wired (A2 UI) | W2 | #796 | 63c46550f | L6 | H11.8 | §1 gate | the owner's zone and the next three runs |
| S2 | W1 | #794 | d86103354 | L2 | H12.2 | §1 gate | interactivity as the clicker; fixes BD-013 |
| S9c-a, A4 Turn on card | W3 | #795 | 8d8011008 | L2 | H12.5 | §1 gate | unfurl cards, Turn on card, triggers-off reply |
| S3 | W1 | #771 | a19c3230d | L3 | H13.3 | §1 gate | verdicts, `OwedStore`, Owed API, `AmbientChanged` |
| A2 wiring | W2 | #804 | c854f5e9d | L4 | H13.5 | §1 gate | `FireTrigger` to dispatch, 1-minute `TriggerTick` |
| S9c-b | W3 | #785 | 9c03e6738 | L0 | H13.8 | §1 gate | Open Graph card for `/o/:id` |
| L7 defect log | break-it | #782 | 8fad159ec | L7 | H14.0 | check | files BD-014, BD-015, BD-016; closes BD-011 |
| BD-018 fix | break-it | #799 | d0c2bb433 | L7 | H14.0 | check, test | drafts and MIME property tests honour `FC_RUNS` |
| BD-021 fix | break-it | #807 | d17e6de89 | L6 | H14.0 | §1 gate | space keys wait for the final rail order |
| L7 evals | break-it | #793 | 3d66bd9c0 | L7 | H14.4 | check | classify and drafts scored; real Slack not run |
| `retryAfterSeconds` | W3 | #797 | c55698cae | L0 | H14.4 | §1 gate | `ChatRejected` carries it from `RateLimited` |
| A4 Turn on (AK-09) | W3 | #809 | 4f81a434e | L2 | H14.4 | §1 gate | only the rule's manager turns it on from Slack |
| A3 wiring (W3a) | W3 | #810 | bea3e9eb9 | L6 | H14.9 | §1 gate | runs start with a routes snapshot; RunGate pre-approves sends only into its places |
| BD-020 fix | break-it | #801 | 47985eef7 | L7 | H14.9 | `22-chat-fuzz` seeds (Fuzz cases) | stored-delivery checks, Command-K exit, exact quarantine titles |
| S4a | W1 | #777 | fffc20e25 | L0 | H15.1 | §1 gate | one delivery path, run notices |
| A3.1 rosters | W4 | #792 | 177dedb0c | L3 | H15.3 | §1 gate | live channel rosters, self-leave, share and unshare refresh |
| S5 | W2 | #784 | 699557a74 | L0 | H15.3 | §1 gate | reaction verbs, tracking, person-started runs |
| Drafts fix | J1 follow-up | #798 | 8b67d47d9 | L3 | H15.8 | §1 gate; evals unscored after merge (Decisions) | catches committed dates, affirmed facts and off-length replies |
| BD-014 fix | W3 | #800 | 98a15b4e7 | L1 | H15.9 | §1 gate | background full snapshot of each shared list |
| S9a pages + S9c pull line | W3 | #783 | 3bf604e16 | L5 | H16.0 | §1 gate | shared list, item and sign-in cards at `/o/:id` |
| A5a | W3 | #781 | 9a8b9a2a1 | L3 | H16.0 | §1 gate; trigger-describe eval unscored: no model keys | `TriggerDescriber`, 48-case suite, describe rate limit |
| RefreshHome dedup | W0b follow-up | #779 | 9f9eef906 | L0 | H16.0 | §1 gate | change-sensitive dedup id |
| S3 segment 2 | W1 | #791 | 436f0ef32 | L3 | H16.4 | §1 gate | `LabelArrivals`, urgent Notify, `RefreshHome` |
| S5 follow-up | W2 | #818 | 9509cf0d7 | L0 | H16.4 | §1 gate | owner-only link; refused reactions DM the reason |
| In chat (`PW-2`) | W4 | #787 | 498121007 | L5 | H16.4 | §1 gate | one grey tracking pill; Draft waiting never replaces your reply |
| L7 E3 results | E3 | #819 | 4515ef235 | L7 | H16.4 | check | files BD-024 and BD-026–028; closes BD-018, BD-020, BD-021 |
| S6b | W2 | #786 | 1150b1379 | L3 | H16.8 | §1 gate | ship and tell |
| L7 W4 report | W4 | #824 | eb20a161c | L7 | H16.9 | check | `PW-2` and `8A8-0` compared; closes BD-028 |
| BD-030 fix | W4 | #821 | 88be8593c | L4 | H16.9 | `test:integration packages/ambient` 175/0 (L7c) | the tick resends notices whose enqueue failed |
| BD-026 fix | W4 | #814 | 82314a5d1 | L5 | H17.2 | 43 in production mode 6/6 (L7c) | a created todo scrolls into view and paints |
| L7c defect log | W4 | #831 | 887c9d531 | L7c | H17.2 | check | closes BD-030, files BD-033 |
| L7c defect log | W4 | #833 | 964b08c69 | L7c | H17.4 | check | closes BD-026; `9Y-2` recaptured |
| W3b route observer | W3 | #823 | a6a7c8581 | L6 | H17.5 | §1 gate | Channel draft and List routes |
| A1.1a + A1.2 | W3 | #827 | 42e9dba29 | L1 | H17.7 | §1 gate | access refs, levels, errors, the `Access` core |
| A5b `triggers_describe` | W4 | #826 | 64b184e70 | L4 | H18.0 | §1 gate | through `Triggers.describe` with the DS-07 limit |
| A1.3 | W4 | #834 | 346296e4b | L4 | H18.2 | §1 gate | `MailThread` and `CalendarEvent` policies |
| W3b follow-up | W3 | #844 | 530642bd2 | L6 | H18.2 | §1 gate | observer failures log at ERROR; RS-06; LR-08 Undo |
| shared-places move | W4 | #845 | 71f856114 | L1 | H18.3 | §1 gate | `@avazal/access` depends only on schema and db |
| A1.1b | W4 | #836 | 00b138f92 | L0b | H18.7 | §1 gate | `accessCases` in access-raising mappers, one `NotPermitted` in schema |
| A1.5 contacts policy | W4 | #837 | b65642df1 | L1c | H18.7 | §1 gate | repositories use the contacts policy's one ownership rule |
| `ProviderNotVisible` rename | W4 | #840 | 87a97592a | L0b | H18.7 | §1 gate | the provider tag can't collide with the access `NotVisible` |
| BD-034 fix | W4 | #849 | 72b3a7703 | L4 | H18.7 | §1 gate; `describe-rate-limit.integration.test.ts` 4/0 | the describe limit is counted in the shared `RateBudgets` store; closes BD-034 |
| Owed chip radius | W4 | #856 | ddca3da23 | L5 | H18.7 | §1 gate | the conversation chip uses the item radius token (part of BD-031) |
| Server dependency hotfix (BD-061) | W4 | #880 | 5e4c23031 | steward | H19.0 | `apps/server` typecheck | re-adds `@avazal/access` to `apps/server`; closes BD-061 |
| LR-09 List route in a shared conversation | W3 | #846 | d1a9480b8 | L4 | H19.4 | §1 gate | half of BD-039; LR-10 is #851 |
| A5b describe box (`261-2`) | W4 | #847 | 586bae00c | L6 | H19.5 | §1 gate | describe box above the Triggers table |
| A2.1 grants and events tables | W4 | #841 | 90dd93801 | L0b | H19.5 | §1 gate | migrations `0110_tenant_keys`, `0111_access_grants`; renumbered by the main sync (BD-041) |
| A1.4 chat policy | W4 | #855 | e90296dd6 | L1b | H19.5 | §1 gate | one cached audience per stream; closes BD-033 |
| L8 fuzz: security and integrity | W4 | #862 | f4c85d66b | L8 | H19.5 | §1 gate | files BD-042–BD-060 |
| L8 fuzz: domain properties | W4 | #867 | b8d075384 | L8 | H19.5 | §1 gate | trigger matching, routes, schedule slots, admit, reactions, Slack blocks and inbound, injection |
| LR-10 route outside the owner's conversations | W3 | #851 | 0c6c78ea8 | L4 | H19.6 | §1 gate | with #846, closes BD-039 |
| A4 `AccessLog` | W4 | #853 | ea3eaafe5 | L0b | H19.6 | §1 gate | grant, revoke and first-open events, history, one-year retention (`prune-access-events`) |

## Not landed yet

| Unit | Wave | State | Blocker |
|---|---|---|---|
| S4b Home, welcome DM, Home settings, unfurl service | W2 | building (L2c) | BD-032 |
| Main sync (renumbered migrations, `connection_id`) | — | building on `brain-l0/sync-main` (L0s) | BD-041 |
| A5b DM describe | W4 | #854 (L2b), in review | — |
| A2.2 `AccessApi`, `SharedChanged` | W4 | not opened | A2.1 (plan order) |
| A2.3 share dialog | W4 | #839 (L5), draft | A2.2 |
| A3.2 `PrincipalAuthentication` | W4 | #857 (L1c), in review | — |
| S9b and S9d | W4 | pages #842 (L5), draft; backend L1c | A3.2 |
| S9c `viewed` | W4 | queued | A4 |
| Draft Edit modal, live agent picker | W2 | assigned to L2b, starts after #854 | BD-035, BD-036 |
| Per-viewer priority, enqueue-only `TriggerMatches` | W1 (A1) | #868 (L4), in review | fixes BD-037, BD-038 |

## Open

Findings from the evaluator (E, `thr_2770efa313c04a69a1d142e35142e8ec`) on `brain` 42e9dba2, rechecked by L7d on 71f856114, plus the gate findings. Each one has a row in [brain-defects.md](brain-defects.md).

| Id | Sev | Owner | Finding | State |
|---|---|---|---|---|
| BD-032 (E B1) | P2 | L2c | S4b: App Home, the welcome DM and link unfurls do nothing end to end (`AssistantHomeNoop`, `apps/server/src/layers/brain-l2.ts:30`) | building |
| BD-035 (E B2) | P2 | L2b, after #854 | The Edit button on a draft DM opens nothing: `modalFor` returns `Option.none()` for `edit_draft` (`apps/server/src/assistant/assistant-intents.ts:186-188`) | open |
| BD-036 (E B3) | P2 | L2b, after #854 | The live agent picker is the `AssistantPicksNone` stub, so Pick agent lists no agents (`brain-l2.ts:23`) | open |
| BD-037 (E B4) | P2 | L4 | Trigger priority conditions never match: `subjectOf` passes `priority: []` (`packages/ambient/src/domain/triggers/match.ts:73-74`), with no per-viewer `priorityOf` | fixed by #868, in review |
| BD-038 (E B5) | P2 | L4 | `TriggerMatches` fires inline instead of enqueueing `FireTrigger`, so a fire that fails is lost | fixed by #868, in review |
| BD-039 (E B6) | P1 | L4 | `Triggers.create/update` skip the route-membership check (triggers-v2.md:81) | fixed in #846 (d1a9480b8) + #851 (0c6c78ea8), closed |
| BD-040 | P3 | L6b | `62-triggers:119` Suggested case is still `test.fixme`, though #774 landed | fixed by #881, in review |
| BD-041 | P1 | L0s | `brain` and `main` both number migrations 0107–0109 | building on `brain-l0/sync-main` |
| BD-061 | P1 | steward | `brain` ddca3da23 failed the `apps/server` typecheck: #836 imports `@avazal/access`, which #845 removed from `apps/server/package.json` | fixed in #880 (5e4c23031), closed; red 18:25Z–18:42Z |
| BD-033 | P1 | L1b | removed members and deactivated chat accounts kept receiving chat events | fixed in #855 (e90296dd6), closed |
| BD-034 | P3 | L4 | the DS-07 describe limit was counted per process | fixed in #849 (72b3a7703), closed |
| BD-042–BD-060, BD-062, BD-063 | per row | L9a, L9b, L8, L6b | L8's fuzz defects (AK-17, FF-02, SR-02, QF-08, QF-03, SC-02, LK-18/UX-01/UX-02, LK-09, QF-04, CC-02, CC-03, LK-11, UX-05, RX-04, blank Contains, SC-01, GET-with-body proxy, MessageArrivals drop; BD-060 is RD-10, the Schedule reads save gap, in #862; BD-062 and BD-063 are two Triggers UI defects, owner L6b). L9b's #872 and #879 close its rows when they land | rows land with L8's PRs; not duplicated here |

## Decisions

- **#798 evals skipped.** #798 merged on the unit and contract gate. Its eval rescore on `brain` was skipped because there are no model keys: Infisical `dev:/e2e` has no `TYPESAFE_API_KEY` or `ANTHROPIC_API_KEY`. Drafts, tracking-reply and trigger-describe are "unscored: no model keys". Each suite is still one command to run later (`bun run eval:drafts`, or `bun --cwd packages/ai eval --suite <name>`), and the two-clean-runs drafts streak is BD-027.
- **A disconnected account's mail is hidden from its owner** (per `access.md`). A1.3's `live(id)` (#834) refuses an object whose mail account is `Disconnected`, for the owner too. L4's A1.3 follow-up adds an explicit test.
- **The describe limiter is a token bucket** (#849, BD-034). It allows a burst of 30 and then one call every 2 s, which is still 30 a minute per member, counted across every server in the shared `RateBudgets` store. The 31st call in a burst is `RateLimited` with `retryAfterSeconds`. It used to be a per-process 60 s window.

## Known limits

- **A revoked member can briefly get content-free chat signals (BD-033, accepted).** From R3's review of #855: while the Slack revoke call is in flight, `Typing`, `AgentStatus` and `AmbientChanged` still reach that member's open stream. The window closes at the next `Changed`, the departure events, the 30 s audience TTL or the session check (≤25 s), whichever comes first. None of those signals carries message content.
- **A DST gap can drop a late schedule slot (SC-01, P3, accepted).** From R2's review of #879: when a DST gap pushes a late slot past midnight, that day's run is dropped, so it never fires twice. It only happens in zones whose transition falls late in the day, such as `America/Scoresbysund`. Accepted as a non-blocking P3.

## Out by design

A6: `ambient-backend.md` PR 4's `AgentLoop` doesn't exist (`packages/agents/src/loop`).

## Not dark

A0.2, S8 and S9a change sign-in and sign-up for every org, not only `assistant`/`triggers` orgs. Sign-in specs (`01-sign-in`, `15-settings-auth`, `28-onboarding`, `28-slack-first-onboarding`): not run yet.

## Tests

| Tier | Result |
|---|---|
| Unit | `bun run test` 31/31 tasks on b17712c (= brain @ 1614b54), dependency-aware since #758 |
| Property | Break-it at `FC_RUNS=10000` on bdda083: all 6 `*.property.test.ts` files pass (ai 4, ambient 17, mail 2, scheduling 6). `drafts` and `mime` honour `FC_RUNS` only with #799 (BD-018), where they pass 4/4 and 2/2 at 10,000 runs |
| Integration | b17712c: packages/ambient 26/26, packages/chat 80/80, apps/server 281/281; 0 leaked resources |
| E2e | E2 subset (see E2 checkpoints): all pass on bdda083 except `40-slack-agent-runs:210` (BD-017, stale spec). E3 full suite on brain d8610335 (1 worker, 1.5 h): 690 pass, 42 fail, 139 skip, 12 did not run. Each failure was rerun with one retry on `brain` and once on `main` 3f72696. Only one fails on `brain` alone, `54-hidden-app-tabs:36`, a stale features stub (BD-028, fixed in the follow-up). Seven are flaky and pass on the rerun: `39-video-lightbox:147`, `47-tab-strip-toggle:28`, `48-slack-home-channel:35` (which also failed on `main`), `51-activity-mark-read:53` ×2, `51-squashed-panes:221` and `54-email-chip-pane:21`. The other 34 also fail on `main`, so they're pre-existing and not brain regressions: `03-comparison` ×6 (visible-text snapshots that differ only in line wrapping), `11-skeleton-parity:80` ×2, `15-gmail-inbox:96` (BD-015), `15-thread-attachments:20` (BD-016), `16-accounts:35`, `17-calendar:218`, `20-chat-composer-media:38`, `20-chat-layout-shift:223`, `21-command-menu:166`, `22-message-types:219`, `23-profiles-and-mentions:166` and `:190`, `26-chat-jump-to-unread:198`, `26-desktop-handoff:18` and `:47`, `35-app-avatar:5` ×4, `38-message-links:91`, `45-app-profiles:56` and `:68`, `46-chat-hover-toolbar:61`, `:73` and `:81`, `48-chat-scroll-up-from-bottom:41`, `50-split-panes:1614` and `56-chat-feedback-motion:72`. Two earlier reruns were OOM-killed at 8 GiB; the final ones ran at 16 GiB. `43-todo-latency` `budget` is BD-026 (production mode only) |
| Shared pages (BD-014 close) | `brain` 9f9eef90 with the Slack fake (steward, `E2E_SLACK_PORT=3091`): `75-shared-list` 3/3 including SP-20, `76-shared-item` 2/2. Harness note: without `E2E_SLACK_PORT`, specs 75 and 76 (and desktop 23) skip every test and still exit 0, so a run without the fake looks green |
| Desktop notification latency | `E2E_SLACK_PORT=47311 bun run test:e2e:desktop 23-notification-latency` on brain 699557a7 (Linux, xvfb): 5/5 pass, 12 samples each, 0 missed. Slack DM → desktop notification p50/p95 in ms: unfocused 52/116, hidden 55/78, minimized 54/80, woken 136/160, elsewhere 38/51. Without the Slack fake all 5 skip |
| Log grep (LK-14) | Every e2e log capture from E3 (`E2E_LOG_DIR`: the full suite, reruns on `brain` and `main`, fuzz, spec checks, desktop latency; 8 dirs): 0 token matches (Slack `xox*`/`xapp-`, Anthropic, GitHub, Google `ya29.`/`AIza`, `Bearer`, OAuth token fields, private keys); 0 of 128 seeded mail and chat strings; 0 of 58 strings the specs type; 0 of the 60 DM texts the latency spec sent. The fake providers' own logs are included |
| Contract | E3 on bdda083: `bun run test:contract` 244 pass, 2 skip (the Linear fake against real GraphQL; real Slack list views), 0 fail |
| Real Slack | not run: the owner chose to skip real-Slack setup tonight. `test:slack-session` also reports `SLACK_PARITY_STATE` expired (`invalid_auth`), which only a person can recapture (`bun apps/desktop/e2e/real-slack/capture.ts`). The owner also skipped applying `infra/slack/manifest.dev.yml` (BD-003), so real-Slack Home, modal and unfurl checks can't run either; fake Slack only |
| Integration flake | `apps/server/tests/gmail/sync-mailbox.integration.test.ts` › "a repeated notification adds no event and costs one history call" failed once in a W4 gate run (3 history calls, expected 2), then passed 10/0 on each of two reruns. Logged as a flake, not a defect; L7 watches for it in the W4 closing gate |
| Quarantined integration | `E2E_QUARANTINE=only bun run test:integration apps/server` on bdda083: 11 pass, 8 fail. Chat surfaces fails 5 (BD-019, L2). Pre-existing and outside brain's scope, not brain defects: calendar API fails 2 and Gmail push 1. All four files have been quarantined since #327 |
| Evals | brain @ 7ae67b1, keys from Infisical dev `/ai` and `/anthropic`. Classify: all 7 targets pass (tabs 82/82, needs_reply precision 32/32, injection 7/7, p95 87 ms, $0.041 per 1,000) ([report](../../packages/ai/evals/reports/2026-11-29-classify.md)). Drafts (Haiku 5.5, judged by Sonnet 5.5), run twice: required gaps 31/32 both runs (draft-10, then draft-08); length 31/32 both runs (draft-25, ratio 0.45); voice 3.97 then 4.00 (target ≥ 4); invented facts 0 then 1 (draft-08 commits to a talk date). The 2026-10-19 baseline report passed all four (voice 4.13), but L3 re-ran that baseline commit (6e3ab869c) with the same models, and one run in two failed with 2 invented facts (draft-10, draft-31). So most of this is run-to-run noise, not a brain regression. L3's prompt fix is #798 (not merged): its last two runs had gaps 33/33 and one miss each, in different cases. Also, in 3 of L3's 12 runs the Sonnet judge returned output that failed its own schema even after retries, so a case went unjudged and counted as missing its gaps. That makes single drafts scores unreliable. #798 has since merged (8b67d47d9), and its rescore on `brain` was skipped: unscored, no model keys (Decisions, BD-027) ([run 2 report](../../packages/ai/evals/reports/2026-11-29-drafts.md)) |
| Owed precision (200 messages, model-judged, for the owner) | — |

## E2 checkpoints

| Checkpoint | brain @ | T0 | Integration | E2e subset (62, 63, 64, 67, 40-slack-agent-runs) | Throughput vs plan |
|---|---|---|---|---|---|
| E2a + E2b (run together at H9.7, after the overnight pause; owner resumed 09:16Z) | 7ae67b1; e2e failures re-run on bdda083 | check (6,084 files), typecheck, knip, `bun run test`: all pass | `test:integration` 691 pass, 0 fail across 15 groups; leak check clean | On 7ae67b1, Slack fake off: 23 pass, 1 fail, 7 skip. The `65-ambient-pill:149` failure passes 2/2 on bdda083, and `65` confirms #755's BD-007 spec fix. `40-slack-agent-runs` skips without the fake; with `E2E_SLACK_PORT` on bdda083 it's 4/5, and `:210` fails twice on stale copy (BD-017, P2) | Behind plan: both checkpoints ran about 3 h after H6.5 because of the pause |

## Fuzz cases

Implemented —/297 · failing-marked —

Web chat fuzz (`22-chat-fuzz`, 40 steps per seed, bdda083 with #801): seeds 4–13 and 17–19 pass. Seeds 14, 15, 16 and 20 pass on a rerun after two more engine fixes: re-hover when a row reflows under the pointer, and return to chat through the rail instead of ⌘1. On web, ⌘1–9 are left to the browser, so the fuzz now switches spaces with the rail and `27-rail-spaces` asserts web ⌘N is inert. BD-021 is the desktop early-press race. Before #801, seeds 1, 4, 6, 7 and 8 failed on engine false positives (BD-020). Quarantined seeds (one at a time, with #801): seed 2 passes; seed 1 passes once remote mail images are stubbed with the shared `serveRemoteImages` helper (it failed 3/3 by 6 px on the reading-position check before, most likely a row in view resizing after an image 404; not confirmed); seed 3 fails 3/3 on a real pre-existing mail privacy defect, BD-025, and stays quarantined. Every 404 still counts as a failure.

## Defects

Open P0 0 · P1 0 · P2 13 (BD-003, owner. BD-015 and BD-016, coordinator to assign: two mail e2e specs that also fail on `main`. BD-017, L2: `40-slack-agent-runs` expects the pre-#637 "Claude" name, also on `main`. BD-019, L2: the quarantined chat-surfaces integration file fails 5 cases on stale link and list shapes. BD-023, L6: ⌘1 or the Home tile before the chat sidebar loads goes to a bare `/chat`. BD-024, L6 to confirm: five desktop `06-chat` tests fail or flake on plain brain on Linux. BD-025, coordinator to assign: inbox thread warmup makes the image proxy fetch a hostile mail's stripped iframe URL, also on `main`. BD-032, L2c: App Home, the welcome DM and link unfurls do nothing end to end. BD-035, L2b: a draft's Edit button opens nothing. BD-036, L2b: the live agent picker is a stub with no agents. BD-037, L4: trigger priority conditions never match; fix in #868. BD-038, L4: a matched fire runs inline, so a failed fire is lost; fix in #868) · P3 5 (BD-022, L3: the drafts `claim_beside_gap` check misses colon, other-phrasing and non-English inclusion claims. BD-027, L3: the drafts two-clean-runs eval streak is still owed after #798. BD-029, unassigned until the coordinator routes it: Triggers editor chips and the in-chat tracking pill are smaller than boards `2MR-2` and `PW-2`. BD-031, L5: the Owed count sits at the far right and times use the long form, against board `9Y-2`; #856 fixed the chip radius. BD-040, L6b: `62-triggers`' Suggested case is still `test.fixme`; fix in #881) · L8's fuzz defects BD-042–BD-060, BD-062 and BD-063 (owners L9a, L9b, L8 and L6b) land with L8's PRs (#862 and #867 have landed) and aren't counted here · fixed overnight 22 (BD-041 in #921 and #955, BD-039 in #846 and #851, BD-033 in #855, BD-061 in #880, BD-034 in #849, BD-026 in #814, BD-030 in #821, BD-028 in #819, BD-014 in #800, BD-018 in #799, BD-020 in #801, BD-021 in #807, BD-013 in #794. BD-001, BD-002, BD-005, BD-006, BD-008, BD-009, BD-010, BD-011, BD-012; BD-011 is still on `main`, which is left untouched); BD-004 closed by workaround; BD-007 withdrawn ([brain-defects.md](brain-defects.md))

## Screenshots

The E3 full run on `brain` d8610335 captured 16 board shots (light and dark), compared with Paper file `01M8J2HGVJV68BAQQCHM2VS245` through `get_screenshot` and `get_jsx`. The Paper boards are light only except `8A8-0` (In chat, dark), so the other dark shots were checked against the file's `--color-dark-*` tokens.

| Board | State | Result |
|---|---|---|
| `6HR-0` Triggers off | `triggers` switched off | Matches in light and dark. The org name is the test org's |
| `6TK-0` Triggers empty | no rules | Table, tabs and empty copy match. The board's "Describe a rule" bar is W4 (`261-2`, `80-trigger-describe`, L6) and isn't built yet. The board's three starter rules contradict plan D2 ("no templates", TV A5), so the board is stale there, not the code |
| `2MR-2` Trigger editor | name, scope, when, routes, route menu, schedule | Layout, copy and rows match. The chips are smaller and lighter (BD-029) |
| gate | loading, error | No board to compare against; checked for token colours only |
| `146-2` Triggers list | a row, a paused key-revoked row with Reconnect (`62-triggers`, `63-trigger-history` on 699557a7) | Toolbar, groups, owner, Last run ("Key revoked"), the muted "Paused" and Reconnect match. The board and plan disagree on the columns: the board has one "Rule" column that reads as a sentence including the agent and routes ("Bug → Capy → Drafts in the thread"), while `docs/plans/triggers.md` (List row) and the code have separate When and Agent columns, with no routes. The board also dims paused rows, and the plan dims only off rows. Owner to pick one, then update the other. Recaptured with rows on `9f9eef90` with the Slack fake: two Team rules (a message rule, a Fridays 16:00 schedule) and four Just you rules (on, paused with Reconnect, Suggested with Turn on, off), light and dark. Suggested and off rows are dimmed; the paused row isn't. #774 has landed, so `62-triggers`' `test.fixme` Suggested case can be turned back on (BD-040) |
| `3JW-2` Trigger history | runs with Failed, Idle and Needs you; dark | Columns, tabs, Agent and Result pills and status match. The fake's runs have no author, so the Message cell shows text without the sender avatar and name. `MessageCell` draws them when the author resolves. Recaptured with five runs across three rules (Idle, Needs you, Failed) on `9f9eef90`, light and dark |
| `9Y-2` Owed | populated, hover actions, Snooze, after Snooze, empty (`71-assistant-owed`, 9/9) | Groups, rows, reason column, hover actions and empty copy match in light and dark. The count placement and short times differ (BD-031). The board's "Run agent ▾" row action isn't in plan D1's action list (Claim, Done, Snooze, Not mine, Not an ask), so the board is ahead of the plan |
| `PW-2` In chat, dark `8A8-0` | each pill stage (claimed, working, PR open, merged, told), Draft waiting while you type, the told ask in the channel (`78-in-chat-tracking` with `IN_CHAT_SHOTS`, and `65-ambient-pill`, 7/7 on `brain` 4515ef23 with the Slack fake) | One grey pill per ask, its stage order and wording ("Claimed · Priya", the agent's name while it works, "PR #1284 · merged", "✓ PR #1284 · told"), the icons, the chip fill and the hairline match in light and dark. The app adds a "PR #1284" stage for an open PR, which the board's four-step strip skips. The pill is 18 px tall with 5 px left and 6 px right padding; the board's (`13J-2`) is 20 px with 6 px and 7 px (BD-029, same `ChipPill` `sm`). The board's thread composer shows the draft filled in for the claimer when it's empty; the spec captures the other case, where the claimer is already typing and the ask shows "Draft waiting" while the composer keeps their text |

`9Y-2` recaptured by L7c on `brain` 82314a5d (after #814), production mode with the Slack fake: `71-assistant-owed` 9/9 including both screenshot tests (0 skipped), plus `43-todo-latency` 6/6. Populated, hover, Snooze, after Snooze and empty match the board in light and dark as before. BD-031 still holds (count at the far right, long times), and the recapture adds two smaller differences to it: a square grey channel tag against the board's rounded outlined chip, and an empty-state illustration the board doesn't draw.

Not compared yet: `261-2` (Describe a rule, waits on W4 A5b). L7 captures each once its PR is on `brain`, with the Slack fake, light and dark.

## Incidents

- 10:30Z, L7: while it generated `.e2e/e2e.env` for E3, a key-name listing split a multi-line value and printed the `GCP_SA_KEY_JSON` service-account key into L7's own thread log. It was not pushed or shared. The owner had already decided to keep that key after an earlier exposure, so it was not rotated. L7 now lists env names with a key-only parser.

## Pre-deploy checklist

Nothing has been deployed. Work through these, in this order, before the API deploy that has to come before `brain` → `main` (§9 Q9).

1. **Migrations and their renumbering (BD-041).** `brain` has `0107_brain`, `0108_chat_file_tasks_synced_at` and `0109_agent_run_routes`, and #841 adds `0110_tenant_keys` and `0111_access_grants`. `main` has its own `0107_agent_connections`, `0108_agent_oauth` and `0109_agent_devices`, which rename `agent_credentials` to `agent_connections` and `credential_id` to `connection_id`. L0s's main sync (#921) renumbers all of brain's migrations to follow main's last one, `0112_agent_identity_transfer`, keeping their order: `0113_brain`, `0114_chat_file_tasks_synced_at`, `0115_agent_run_routes`, `0116_tenant_keys`, `0117_access_grants` and `0118_link_chat_grants` (#894). It regenerates the snapshots and journal, and main's files stay byte-identical. After #921 lands, reset every local or preview database migrated on brain's old numbering with `bun run db:reset`. Drizzle skips main's 0107–0111 on such a database and re-runs brain's SQL, so the migrate fails and rolls back. #955 renumbers brain's chain once more, after main's `0113_agent_artifacts` and `0114_viewable_shares`: `0115_brain`, `0116_chat_file_tasks_synced_at`, `0117_agent_run_routes`, `0118_tenant_keys`, `0119_access_grants`, `0120_link_chat_grants` and `0121_chat_file_canvas` (#907). Reset every local or preview database migrated on brain before #955 with `bun run db:reset` too: drizzle applies main's `0113_agent_artifacts` and `0114_viewable_shares`, then re-runs brain's renumbered SQL, which fails on the existing tables and rolls the whole migrate back. Before deploying, check that a database at main's latest migration applies brain's renumbered migrations cleanly, that a fresh database applies the whole chain, and that `data-loss.json` is unchanged. `0118_tenant_keys` takes an ACCESS EXCLUSIVE lock on `mail_threads`, `contacts` and `calendar_events` while each unique index builds (#841), so run it off-peak.
2. **`AVAZAL_APP_ORIGIN` (#777).** Set it for staging and preview. `deliver-notice.ts` defaults to `https://www.avazal.com`, so outside production every notice link would otherwise point at production.
3. **Trigger-tick schedule (#804).** The deploy creates the `${APP}-trigger-tick` EventBridge schedule (`infra/server.sh:542`). It runs `rate(1 minute)` and sends `TriggerTick` to the jobs queue on message group `trigger-tick`. Until it exists, scheduled triggers and the #821 resend never run in production, so confirm it after the deploy.
4. **The #821 resend backlog.** From the first tick, the sweep re-queues every Notify receipt from the past 24 hours that has no `dmTs` and isn't undone, because rows stored before #821 have no `queuedAt`. It takes at most 100 receipts a tick (`RESEND_CHUNK`, so 100 a minute), and delivery re-checks each recipient's DM setting, so people with DMs off get nothing. Count those rows first: a backlog of N drains in about N/100 minutes, and up to a day of old notices arrives as a burst.
5. **Prune-access-events schedule (#853).** The deploy creates `${APP}-prune-access-events` at `rate(1 day)` in `infra/server.sh`, next to `sweep-keys`. It sends `PruneAccessEvents` on message group `access:schedules`, which deletes `access_events` rows older than 365 days in batches of 1,000. If it fires before the new worker runs, the old worker logs the job as undecodable and drops it, which is harmless. Confirm it after the deploy.
6. **Slack manifest.** Apply `infra/slack/manifest.prod.yml` (S1, #761) to the production Slack app: App Home tab, `unfurl_domains`, `links:read`/`links:write`, `im:history`, and the `app_home_opened` bot event. Until it's applied, Home, unfurls and DM describe do nothing in production. Apply `infra/slack/manifest.dev.yml` to the dev app too (BD-003), so real-Slack Home, modal and unfurl checks can run.
7. **Autumn features.** Create `assistant` and `triggers` (§9 Q7). Both features stay dark until they exist.
8. **A2.3 live Slack check (access plan, A2.3 "Done when").** The share dialog (#839) and the panel access line (on the mail thread, the contact card and the calendar event) have only been checked against the Slack fake: specs `84-share-dialog` and `85-panel-access`. Before the deploy, repeat that check in the `avazal.slack.com` sandbox (`T0CB9435L4X`, the `#parity` conversations only). Share a thread with a teammate, then with a channel and with the workspace. Change the level and remove it. Confirm that the line under the subject updates without a reload, and that the teammate sees the item at the level granted.

## Local follow-ups for the owner

- Run the drafts eval streak on `brain` once eval keys are available: #798 merged without two clean runs in a row (BD-027, L3).
- Update board `6TK-0` (Triggers · empty): its three starter rules are stale against plan D2's "no templates" decision (TV A5). The code is right, so the board needs to change, per "board first".
- Decide board or plan for the Triggers list columns: board `146-2` has one "Rule" sentence column with routes, while the plan and the code have When and Agent columns. Do the same for Owed's "Run agent ▾" action, which is on board `9Y-2` but not in D1.
