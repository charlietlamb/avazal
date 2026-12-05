# Benchmark v2 for event linking

> **Debugging fixture only. Not gate evidence.** No v2 number supports an accuracy claim, and an audit pass does not change that: the audits check that v2.4-dev is a sound point-in-time dev fixture, nothing more. There is no held-out evidence and no evidence for the 95% target. That target cannot be shown on Avazal-only data today: the judgement strata have no real chat or tickets, and the structural strata are join checks (see [Can the held-out gate be met?](#can-the-held-out-gate-be-met)). Test is unlabelled, confirm is sealed, and `LEDGER_OPEN_CONFIRM` is unset.

Benchmark v2 is a dev debugging fixture for event linking, larger than the small synthetic L1 set and built from real GitHub history. It does not measure the 95% per-event D1 target in [the linking program](linking-program.md). It is scored with the committed D1 scorer (`bench/linking/arena/event-score.ts`) and runs through the arena like every other tier. The research it follows is in [benchmark-v2-research.md](benchmark-v2-research.md).

All chat and tickets are synthetic (written by a model), and are labelled synthetic everywhere they appear. No real Autumn Slack is in v2 yet.

## Releases

| Version | Split | Focals (gold + disputed) | Events in world | Paid spend |
|---|---|---|---|---|
| v2.0-dev | dev | 319 | 2,639 | $0 |
| v2.1-dev | dev | 315 | 2,639 | $0 |
| v2.2-dev | dev | 316 + 57 | 2,973 | $0 |
| v2.3-dev | dev | 313 + 54 | 3,263 | $0 |
| v2.4-dev | dev | 269 + 118 | 3,263 | $0 |

**Changelog.** 2026-12-05, v2.4-dev: an opening whose reference to another PR is masked keeps its `refs` gold to that PR ([gold rule 2](#gold-rules)); a merged or closed row carries the title at that moment; an adjudication must cite both labels on one current packet; [gold rule 7](#gold-rules) (replies) is decided as topical-by-content and frozen as label guide v2 (`BLIND-v2.md`). No label was rerun, relabelled or adjudicated. The two event changes made 272 of the 473 blind packet digests stale, which took dev gold from 2,755 gold / 70 disputed to 2,532 / 293 (see [What moved in dev (v2.3 to v2.4)](#as-of-input)). Every reply label still follows guide v1, and a guide-v1 label no longer counts toward a reply's gold, so the 82 replies that were still gold are disputed too until the blind relabel: dev is 2,450 gold / 375 disputed. Guide v2 was edited once, before any label was made under it (see [Label quality](#label-quality)).

v2.0 to v2.2 are withdrawn. v2.0 and v2.1 had leaky blind packets, credited failed rows and rebuilt GitHub rows from final PR state. v2.2 still took commit membership from the final PR commit list and stamped deploy outcomes at run creation, and its blind labels were not bound to the packet they judged. No v2.0 to v2.2 number counts. v2.3-dev failed both audits as a point-in-time fixture (stripped cross-PR references scored as "no link", merged rows carrying the opening title) and is superseded by v2.4-dev.

v2.4-dev judgement gold comes only from the digest-bound relabel made for v2.3-dev: Claude Sonnet 5.5 and GPT-6.2 Sol each labelled all 473 blind focals (431 chat and ticket, 42 PR openings) on the same packets (see [Label quality](#label-quality)). Only labels whose packet digest is still current count; the rest are disputed as stale. **Dev gold is reduced until both families blind-relabel every stale chat, ticket and PR packet, not only the replies.**

| Stratum | Labels | Gold | Disputed | Independent trails with gold | of which human-authored | Released gold |
|---|---|---|---|---|---|---|
| commit | 1,246 | 1,246 | 0 | 453 | 229 | 40 |
| pr-id | 81 | 79 | 2 | 79 | 79 | 40 |
| pr-free | 370 | 358 | 12 | 358 | 358 | 40 |
| comment-review | 457 | 457 | 0 | 114 | 15 | 40 |
| deploy | 240 | 240 | 0 | 222 | 79 | 40 |
| ticket (synthetic) | 39 | 15 | 24 | 15 | 15 | 15 |
| chat-id (synthetic) | 77 | 14 | 63 | 14 | 14 | 14 |
| chat-free (synthetic) | 315 | 41 | 274 | 41 | 41 | 40 |

A focal's gold class says what it takes to get it right. An edge is a **join** when its relation is `contains`, `child_of` or `ships`, when the focal's own text names the target (a `#N`, PR URL or ticket key the production resolver reads), or when it is a PR's `refs` to the PR whose head branch is its base branch. Every other edge is **judgement**. The 269 released gold focals are 71 `no-link`, 183 `structural-only`, 4 `mixed` and 11 `judgement-only`.

## What the gate is

- **Structural strata are join checks, never linking-judgement evidence.** Commit, pr-id, pr-free, comment-review and deploy (`JOIN_STRATA` in `spec.ts`) are rebuilt mechanically from committed GitHub data. They catch regressions in joins and are reported in their own table.
- **The judgement strata are the gate that matters**: ticket, chat-id, chat-free, plus the PR focals whose gold depends on judgement (a PR implementing a ticket it does not name). The weighted score uses only these strata, and balances focals with and without gold so that abstaining scores 0. Strata with no released focals are left out of the weighting and listed in `weightedOver`.
- **Every reported number prints the do-nothing floor beside it.** A stratum result is evidence only where it clears its floor.
- **Disputed labels are kept and reported** as their own family (`disputed:<stratum>`), never silently dropped and never in the gold headline.

## Run it

```sh
cd packages/ledger
bun run arena --approach <slug> --tier V2 --split dev          # live with TYPESAFE_API_KEY, --dry for the fake judge
bun bench/linking/corpora/v2/report.ts <arena result json>    # per stratum, per gold class, judgement headline, joins, disputed; each with Wilson and Clopper-Pearson intervals and the do-nothing floor
bun bench/linking/corpora/v2/manifest.ts                      # rewrite the raw, guide and dev sections of manifest.json after an intended input or gold change; reads no held file
```

The holder's `--held-test` rebuild is not a default command and is described under [Splits, sealing and the manifest](#splits-sealing-and-the-manifest).

**Scoring rules** (`score.ts`). A run's rows must be exactly the focal set: a missing, extra or duplicate row rejects the whole run file. A failed row, or a row with any failed call, is wrong under every measure. Both rules come from `healthyDecisions` and `goldOfWorld` in `arena/event-score.ts`. A run where every row fails scores 0.

## Sources

- **Avazal's own GitHub history** (`charlietlamb/avazal`, 2026-10-18 to 2026-12-04): PRs and PR comments from the existing snapshot (`corpora/avazal/snapshot`); the repository activity log of every push, force-push, branch creation and deletion (`raw/ref-events.jsonl`, 4,736 events) and the commit graph of every commit any of them reached, force-pushed-away commits included (`raw/commits.jsonl`, 6,976 commits; both built by `refs-build.ts`); inline review comments (`raw/review-comments.jsonl`); deploy-server, deploy-web and desktop-release workflow runs with creation and completion times (`raw/*.jsonl`); and opening-time PR text (`raw/pr-history.jsonl`, `raw/edited-reviews.json`, built by `history-build.ts`).
- **Synthetic chat and tickets.** Batches of 8 concurrent real merged PR trails were given to Claude Opus 5.5 with [GENERATE.md](../../packages/ledger/bench/linking/corpora/v2/GENERATE.md). Each returned about 100 Slack-style messages and 10 Linear-style tickets with its intended links. Tone is from the brief, not from real Slack.
- **Public sources** are not ingested. See [Public sources](#public-sources) for the licence check and counts.

## As-of input

Every row the linker sees, and every gold edge, uses only what existed at that row's own time. Nothing is taken from a PR's final state.

1. **Ref state is rebuilt from push events.** `refs.ts` replays the activity log over the commit graph. A commit is delivered by the first push, force-push or branch creation whose new tip reaches it, at that event's time and on that event's ref. A ref's tip at any time is the `after` of its last event at or before that time.
2. **Commit rows are push rows, owned by the ref they were pushed to.** A commit row is stamped with its delivering push and carries that push's ref and the commit's git author name. It belongs to the PR whose head is that ref and which had not yet closed at the push (the first such PR in creation order). A commit first pushed to a branch that never had a PR belongs to no trail. The final PR commit list is not read at all. Commits later force-pushed away keep their rows, because the ref held them at the time.
3. **A PR's opening `contains` is the ref difference at opening.** `contains` holds exactly the commits reachable from the head ref's tip and not from the base ref's tip, both as of the opening (`membership.ts`). The base is the opening base (before any `BaseRefChangedEvent`). If either tip is unknown at opening, the opening focal is dropped and counted; if a contained commit has no row in the split, that edge is dropped and counted.
4. **`child_of` is a push to the head while the PR is open.** A commit pushed to the PR's head after it opened is `child_of` the PR. One pushed before the opening has no PR to link to, and neither has one pushed between a close and a later reopen (`gaps` in `pr-history.jsonl`, from `ClosedEvent` and `ReopenedEvent`); a PR sitting closed is also no stacked base. No PR in the committed windows was reopened, so this changes no row today. Ref events in the same second replay in a fixed order: by ref, then following each ref's `before` to `after` chain, whatever order the log lists them in.
5. **Stacked refs.** A PR opened onto a branch that is the head of another PR open at that moment `refs` that PR. A later PR reusing the branch name does not count.
6. **Deploy outcomes appear at completion.** A deploy row is one event at the run's completion time (`completed_at`, from the run's `updated_at` once completed; any later re-run can only make it later), carrying its conclusion. It `ships` the PR whose merge commit it built when the merge preceded the run. Runs without a completion time are dropped and counted (0 in this release).
7. **Opening-time text.** Titles use the title before the first rename after opening; bodies and PR comments their original text from the edit history; review comments updated more than a minute after posting are dropped as possibly edited (75 of 450). A comment or review naming a PR number newer than every PR open at the time is dropped as hindsight. An opening that names another PR has that PR's title, branch and commit references masked using the target as it stood at the opening (its title then, the commits pushed by then), never its final snapshot; a target not yet opened masks nothing. Masking changes only the text shown; the gold is read from the unmasked opening text ([gold rule 2](#gold-rules)). A merged or closed row carries the title as it stood at that moment, never the opening title or the masked one.

**What moved in dev (v2.2 to v2.3).** Commit rows went from 956 to 1,246: 311 commits pushed to a PR's head but missing from its final list now have rows, and 21 rows were removed. 43 opening focals changed their `contains` set, mostly gaining commits that were on the head at opening. All 21 `contains` edges that the v2.2 audit found pointing at a commit whose push ref differed from the PR's head (all in PR 135, merged in from `cleanup/db-*` branches that never had a PR) are gone; they are the 21 edges dropped as unrecoverable. No opening focal was dropped for an unknown tip. Of the 240 deploy rows in dev trails, 235 moved from creation to a later completion time and 5 were unchanged (completion in the same second as creation).

**What moved in dev (v2.3 to v2.4).** No event was added or removed (3,263). 12 merged or closed rows changed their title to the title at that moment. 28 of the 30 dev openings with a masked reference gained the `refs` gold to the PR they cite (for example PR 47, "Supersedes the earlier PR", now `refs` PR 46; it had no link). That adds one PR opening to the PR blind stream. Blind packets chain their digests, so these two changes made 272 of the 473 packet digests stale, the same 272 for each family. 264 of those focals depend on a blind label and were marked disputed mechanically, with the reason and the old and current digest in `labels/queue.json`; none was relabelled or re-judged. The other 8 are gold by structure alone and need no blind label, so they stay gold and no stale judgement is kept. The 8 are PR openings 177, 180, 281, 282, 284, 406, 407 and 408. A blind label on a PR opening decides one thing only, whether the PR implements a ticket it does not name ([gold rule 4](#gold-rules)). None of these 8 has an `implements` edge in its gold: every link they carry (`contains`, `refs`) is a join read from the as-of record. Their packets changed, but nothing a labeller said is part of their gold, so there is nothing stale to dispute. Staleness alone took gold from 2,755 to 2,532 and disputed from 70 to 293: 223 labels left gold (152 chat-free, 40 chat-id, 18 ticket, 13 PR openings), and the 264 stale entries in the queue include 41 that were already disputed. The guide-v1 reply rule below then moved 82 more replies (66 chat-free, 16 chat-id) from gold to disputed, giving 2,450 gold and 375 disputed.

**Tests** (`v2.test.ts`, "as-of events"): every commit row's time and ref equal its delivering push, and that ref held the commit then; every `contains` edge is on the head and not the base at opening; a commit is `child_of` a PR exactly when it was pushed to its head while open; every deploy row is at its completion time; scrambling every PR's final title, body, base, commit list, files, state, closing issues and cross-references (with the opening values kept only in the history) leaves every event and gold edge byte-identical; for each opening in turn, rewriting everything any PR did after that moment (later titles, bodies, bases, merge and close state, comments, commits, deploys, reviews, and every PR opened later) leaves that opened row byte-identical (this rewrites each target's later titles and its merge, close and merge-commit fields, and the head branch of every PR opened later; the head branch of a PR already open is an opening-time fact and is kept); an opening with a masked reference keeps its `refs` gold to the masked PR (PR 47 to PR 46); every merged or closed row carries the title at that moment; a reopen gap and same-second ref events each have a fabricated case; every gold edge points at a subject seen before its focal.

## Gold rules

1. **As-of.** A link whose target does not exist yet belongs to the later endpoint and points back at the earlier one: a commit pushed after the PR opened is `child_of` the PR; a ticket created after its PR opened `refs` the PR instead of being implemented by it.
2. **Structural gold** (`source: structural`): the edges in [As-of input](#as-of-input); PR comment and review `child_of` PR; `#N` or PR URLs in a PR body, commit message or comment `refs` that PR when it is already open. Half of the PR openings that cite other PRs have the reference masked in the text the linker sees, picked by hash. Gold is read from the unmasked opening text, so a masked opening keeps its `refs` edge to the PR it cites and `pr-free` holds real cross-PR links without an identifier. Because the shown text no longer names that PR, such an edge is a judgement edge, not a join.
3. **Ticket keys.** A ticket key visible in a GitHub event's text links to that ticket when it already exists: `implements` in a PR's title, `refs` anywhere else.
4. **PR implements a ticket.** An `implements` edge the PR does not name stands only if both blind families independently pick that ticket from the PR's as-of packet. Otherwise it is disputed.
5. **Generator gold** (`source: generator`): the generator's intended links for chat and tickets, checked against the as-of rule. Gold only when two families agree with it exactly on the same current packet.
6. **`ask`** means a careful teammate with the as-of view could not tell which work is meant. Abstaining is correct and any link is wrong.
7. **Replies (topical by content).** `replies_to` is context only, as in [the link model](link-model.md): a reply joins work only through its own judged link. A reply that says or asks something about the thread's work `discusses` it, resolved through the thread. A bare status reply ("merged", "done", "pushed a fix") is a `link` when exactly one target is identifiable in the thread as of the reply, `ask` when several are, and `none` when there is none. A pure acknowledgement or social reply ("thanks", "ok", a thumbs-up, "will do") carries no link. The closed phrase lists and worked examples are in label guide v2 (`BLIND-v2.md`).

**Rule 7 is not yet in the v2.4-dev labels.** Both families labelled under label guide v1 (`BLIND.md`), which says a short reply is about whatever the thread is about. Guide v2 is frozen in this release (its hash is in the manifest) but no reply was relabelled or adjudicated under it. A guide-v1 label never counts toward a reply's agreement or adjudication, so no reply is gold in v2.4-dev: all 235 dev reply labels are disputed and marked `reply labelled under guide v1; blind relabel under guide v2 pending`. 139 of them sit on a stale packet; of the 96 on a current packet, the two families agreed under guide v1 on 82 and disagreed on 14. Those 82 were gold until this release and are kept out of every dev number here, so no dev figure in this document includes a guide-v1 reply label. A reply stops being pending only when labels recorded with `"guide": "v2"` from two families sit on one current packet; one v2 label is not enough. Under v2.3-dev, rule 7 would have changed 6 agreed gold replies ("amazing ty", "oh nice", "on it", "thank god", "that was fast lol" and a bare check mark) and left 16 more borderline; the guide was written from the rule, without looking at any linker output or score. The relabel has not started: it waits for both auditors to pass the guide at its current hash.

These rules live in `github.ts`, `membership.ts`, `corpus.ts` and `review.ts` and run on every split; test and confirm get them through code, without anyone opening those splits.

## Label quality

Every label records `source`, `confidence`, `status` (`gold`, `disputed` or `invalid`) and a note (`label.ts`).

- **As-of blind packets.** `blind.ts` cuts the focals into streams ordered by time (layouts in `labels/packet-sets.json`). Each packet holds one focal plus only the events since the previous packet in its stream, up to and including the focal. A test checks that no packet holds an event after its focal.
- **Labels are bound to model and packet.** Every blind label records `model`, `family` (checked against the model id: `claude-*` anthropic, `gpt-*` openai, `gemini-*` google) and `packet`, the SHA-256 of the exact packet bytes. Each packet carries the previous packet's digest, so a digest covers everything the labeller had read in that stream. Review rebuilds every listed packet set from the current corpus; a label whose digest is not current is stale and does not count. This replaces the manual superseded list.
- **Gold needs two families on one packet.** A label that needs blind confirmation is gold only when agreeing labels from at least two different families exist on the same current digest. Any bound label that disagrees marks it disputed.
- **Adjudication cannot bypass this.** A decision in `labels/adjudication.json` (`{ focal, verdict, links, by, resolves }`) must cite the two label records it resolves (`{ model, packet }` each); both must exist for that focal, come from different families and sit on one and the same current digest. Every target must be visible as of the focal, and the verdict must match the links. A failing decision throws.
- **State in v2.4-dev.** The 450 Claude Sonnet 5.5 and 450 GPT-6.2 Sol labels made for v2.2 have no packet digest and cannot be bound after the fact, so they are kept as `labels/leaky/unbound-*.json` and not read. For v2.3-dev, dev was relabelled from scratch on packet sets of 5 chat streams and 2 PR streams: `labels/blind-claude-sonnet-5-5.json` (Anthropic) and `labels/blind-gpt-6.2-sol.json` (OpenAI), 473 labels each, every one carrying its packet digest. Each labeller saw only its own stream, in order, with no generator labels or other family's labels. On those packets the families agreed exactly (verdict, targets and relations) on 386/431 chat and ticket (89.6%) and 41/42 PR openings; verdict only 442/473. The v2.4-dev event changes left 201 of the 473 digests current, so the labels on the other 272 no longer count. The 375 disputed labels are in `labels/queue.json`: 264 stale (each entry names the stale digest and the current one), 96 replies on a current packet that have only guide-v1 labels (82 where the families agreed, 14 where they disagreed) and 15 other family disagreements. None is adjudicated, and none was relabelled.
- **Label guides are frozen.** `BLIND.md` (v1) and `BLIND-v2.md` (v2) are hashed in the manifest under `guides`; a test fails when either file changes. Guide v2 was edited once on 2026-12-05, before any label was made under it, after both audits of the first text (SHA-256 `1be83aee…47d25c`): the filler list is closed, thread targets come from the text of earlier replies and never from their labels, a reply whose root the labeller has not read has a rule, reaction-only replies ("great work") are `none`, and the relabel replaces both family files. The file carries a change note at its top and its hash is now `2a7cea08…4d22e1`. From the first v2 label on, a new rule or example is a new guide file and version.

Tests (`review.test.ts`): two labels from one family are not gold; two families on a stale digest, or on different digests, are not gold, and the note names the stale and current digests; changing one event changes that packet's digest and every later one in its stream; an adjudication citing fewer than two records, one family, a stale digest, or two different current digests throws; a valid adjudication becomes gold; a label whose family does not match its model is rejected; a reply with only guide-v1 labels is disputed and pending while the same labels make a root gold; one guide-v2 label does not clear it, whatever guide-v1 labels sit beside it; two families under guide v2 on one current packet make it gold; a guide-v1 label cannot dispute or adjudicate a reply.

## Splits, sealing and the manifest

| Split | Window (UTC) | Status |
|---|---|---|
| dev | 2026-10-18 to 2026-11-20 | Open |
| test | 2026-11-21 to 2026-11-28 | Built for counts only; unlabelled |
| confirm | 2026-11-29 to 2026-12-04 16:00 | Sealed, following `bench/linking/confirm/` |

Every trail (a PR with its commits, comments, deploys, chat and tickets) must fall wholly inside one window. Building test or confirm goes through `requireOpen` (`held.ts`), which checks the holder's opt-in first, before the held directory is even resolved, so nothing under it is stat'ed, listed or hashed without it: `LEDGER_OPEN_CONFIRM` for confirm, `LEDGER_REBUILD_HELD_TEST=1` for test. Test and confirm are never pooled to reach a sample size, and confirm is opened once.

**Manifest.** `corpora/v2/manifest.json` freezes, per split and stratum, the label, gold, disputed and released counts, the independent trails behind them, a hash of the split's events, and a hash of the released gold (focal, verdict, links). It also holds a hash of every committed raw input and of each label guide. It carries no labels or text. Confirm is recorded as sealed and is not built; its inputs are frozen through the raw-file hashes. A test fails when the builders no longer reproduce the manifest, so any change to inputs or gold has to be committed as a manifest change.

**Inputs that are not committed.** The test split's generated chat and tickets (`held/test/batch-0.json` to `batch-3.json`) are git-ignored and stay with the benchmark thread. The manifest's `held.test` section names each file with its SHA-256. `requireOpen` refuses to build test unless exactly those files are present with those hashes, naming every missing, altered or undeclared file, so a clean checkout cannot silently build a smaller test split. Without them the committed inputs alone give 1,039 events instead of 1,453 (the 414 chat and ticket rows are absent), and 219 pr-free and 30 pr-id released instead of 199 and 29, because the 21 PR openings whose gold depends on an unlabelled generated ticket are no longer held back as disputed. The manifest command rebuilds only the raw, guide and dev sections by default and carries the held sections over untouched.

**The one held operation.** Rebuilding the test section is the only operation that reads the held test inputs, and it takes two explicit steps by the holder: the environment variable `LEDGER_REBUILD_HELD_TEST=1` and the flag `--held-test` on the manifest command. It first checks the present files against the existing pins and stops on any mismatch; it never writes a new pin, and a pin changes only by a deliberate edit to `held.test`. The variable is set in no package script, commit hook, CI config or command in this document (a test checks the root and ledger package scripts, `turbo.json`, every husky hook and every workflow), and nobody runs this operation before the freeze without the coordinator's say-so. Without the variable, an ordinary test run or commit hook reads no held file: the test-section check is skipped, every other build of the test split is refused, and the dev, guide and raw checks still run. The rebuild logic stays covered by the default suite on synthetic temporary directories (missing, altered and undeclared files, a rebuild that matches its pins, and a check that the held directory is never resolved without the opt-in).

Two kinds of read are kept apart here. A **machine read** is code hashing the held files or rebuilding the split from them; a **human inspection** is a person or model opening, printing, scoring or labelling the content. **The held test inputs have been machine-read.** Up to and including the commit before this gate (`6b7f9e2b`), a test in the default suite hashed the four batch files and mechanically rebuilt the test section to compare it with the committed manifest. In the owner's workspace, where the files are present, that test ran on focused runs and in every commit hook, and the v2.4-dev rule changes reached the test section by the same kind of rebuild. Nothing was written to the held files, and the test content was never printed, inspected, scored or labelled. That last statement is the benchmark thread's own; the manifest cannot prove it and proves only what follows. The four batch-file pins are unchanged, so the generated inputs are the same bytes; the events hash went from `a499efb7…8add2` to `5a037783…9fdac`, pr-id released gold from `a380ccf1…` to `17d655fb…` and pr-free from `8414f360…` to `a72ac69c…`; every count is unchanged.

**What is not sealed.** The raw GitHub inputs for all windows are committed, and so is the code that turns them into structural gold. Anyone can rebuild test and confirm structural gold, which is acceptable only because structural strata are join checks.

## Release sampling

`release.ts` ranks focals by a hash of the event key.

- **Dev:** up to 40 gold focals per stratum, at most 5 per trail.
- **Held splits:** at most one focal per independent trail per stratum, with no per-stratum cap.
- **Both:** at most a quarter of a stratum's focals from automated accounts (bots, Vercel, GitHub Actions).

Disputed labels are sampled the same way into their own family.

## Can the held-out gate be met?

**Rule.** A stratum passes only if its point accuracy is at least 95% **and** the exact one-sided 95% Clopper–Pearson lower bound is at least 0.90, computed on at most one focal per independent trail, so each observation is a cluster and the bound needs no design-effect correction. A stratum needs at least 120 such trails; plan for 180 to 200. Test and confirm are never pooled.

| Trails n | Correct needed | Misses allowed | Lower bound there | Chance of passing at true 95% | at true 97% |
|---|---|---|---|---|---|
| 40 | 40 | 0 | 0.928 | 13% | 30% |
| 100 | 96 | 4 | 0.911 | 44% | 82% |
| 120 | 114 | 6 | 0.904 | 61% | 93% |
| 180 | 171 | 9 | 0.914 | 59% | 95% |
| 200 | 190 | 10 | 0.917 | 58% | 96% |

The 95% point rule binds before the bound does from n = 120 on, so a linker that is truly at 95% passes only about 60% of the time at any size; one at 97% passes reliably from about 180 trails.

**What Avazal can supply in the test window** (from the manifest; human-authored means the focal's actor is not a bot):

| Stratum | Kind | Gold trails | Human-authored | Releasable under the rules | Meets 120? |
|---|---|---|---|---|---|
| commit | join check | 257 | 4 | 5 | No: almost every commit in the window is by the Hoplite bot |
| pr-id | join check | 29 | 29 | 29 | No |
| pr-free | join check | 199 | 199 | 199 | Yes, as a join check only |
| comment-review | join check | 39 | 0 | 0 | No: all 39 are bot comments |
| deploy | join check | 131 | 2 | 2 | No: almost every run is triggered by the bot |
| ticket | judgement | 0 real | | 0 | No real tickets |
| chat-id | judgement | 0 real | | 0 | No real chat |
| chat-free | judgement | 0 real | | 0 | No real chat |

The test-window comment collection found no human comments either: GitHub holds no inline review comment after 2026-11-17, and all 1,200 PR comments created from 2026-11-21 to 2026-12-04 are from `usehoplite[bot]` (619) or `vercel[bot]` (581). Of the PRs created in each window, 270 (test) and 309 (confirm) have a comment inside their window, but none by a person.

**Conclusion.** The 95%-with-bound target cannot be shown on Avazal-only data today. At most one structural stratum (pr-free) reaches n as a join check, and the judgement strata, the gate that matters, have no real data. Real chat and tickets are required: the Autumn export (#1300) is on hold, and the public sources below are far short.

## Public sources

Public sources would be labelled `public-source` and reported apart from Avazal and from synthetic data: they are evidence about the linker on real text, not about Avazal's own data. The same rules would apply: windows frozen by date before any linker run, trails wholly inside one window, two families on digest-bound packets, disputes adjudicated. Nothing is ingested yet.

**Licence check.**

- **Lean community Zulip** ([Zulip terms](https://zulip.com/policies/terms)): authors keep their content. Web-public channels may be viewed by anyone, and other use is licensed only as the service's functionality permits. The [public archive](https://leanprover-community.github.io/archive/) states no content licence and was last updated in February 2026.
- **ASF Jira:** no Jira-specific reuse terms found. Under the [contributor agreements](https://www.apache.org/licenses/contributor-agreements.html) and [Apache-2.0 clause 5](https://www.apache.org/licenses/LICENSE-2.0), contributions submitted for inclusion are Apache-2.0. Whether a Jira discussion comment is such a contribution is unresolved.
- **GitHub PR text** ([Terms of Service](https://docs.github.com/en/site-policy/github-terms/github-terms-of-service) D.3, D.5, D.8): authors own their content, and other users are licensed only as GitHub's functionality permits. mathlib4's Apache-2.0 licence covers the repository and its contributions, probably not PR discussion.

**Decision.** Until redistribution is clearly permitted, only fetch scripts, ids and content hashes may be committed; fetched text stays in a git-ignored cache, as for the private corpus. Even that cache rests on public viewing rather than an explicit research licence; asking the Lean community and the ASF would settle it.

**Counts** (PRs created and closed inside the window; references found by number or key):

| Source | Window | PRs created | Closed in window | Referenced in chat or ticket, closed in window | Judgement-dependent (upper bound) |
|---|---|---|---|---|---|
| mathlib4 ↔ Zulip | test | 400 | 141 | 46 | about 24 |
| mathlib4 ↔ Zulip | confirm | 263 | 99 | 35 | about 11 |
| kafka ↔ Jira | test | 103 | 40 | 28 (key in PR title) | 23 PRs without a key, unmatched |
| kafka ↔ Jira | confirm | 105 | 38 | 27 (key in PR title) | 32 PRs without a key, unmatched |
| spark ↔ Jira | test | 190 | 53 | 50 (key in PR title) | 5 PRs without a key, unmatched |
| spark ↔ Jira | confirm | 224 | 62 | 57 (key in PR title) | 15 PRs without a key, unmatched |

Every counted Zulip hit is a number in text, and every Jira hit a key in a PR title, so all are joins. The judgement-dependent column is a generous bound (PRs discussed in two or more messages, or PRs with no key whose issue is not yet matched). Every bound is far below 120 per stratum per window. The Zulip counts come from about 8,650 web-public messages since 2026-11-21 and may include false positives from bare `#NNNNN` numbers in other repositories.

## Baseline

The arena `baseline` with the fake judge (`--dry`, no spend) on v2.4-dev, D1 with the do-nothing floor beside it. It is a debugging check of the pipeline on the dev fixture: dev-only, not a linker result and not held-out evidence. It is scored on the reduced gold: disputed labels (stale ones, and every reply, since all replies still carry guide-v1 labels) are excluded from every gold row and reported apart as their own families. No number below includes a guide-v1 reply label as gold.

| Scope | n | D1 | Wilson 95% | Do-nothing floor |
|---|---|---|---|---|
| judgement headline (synthetic) | 69 | 49.3% (34) | 37.8–60.8 | 63.8% |
| judgement, weighted balanced | 69 | 24.1% | | 0% |
| ticket (synthetic) | 15 | 60.0% (9) | 35.8–80.2 | 60.0% |
| chat-id (synthetic) | 14 | 57.1% (8) | 32.6–78.6 | 0% |
| chat-free (synthetic) | 40 | 42.5% (17) | 28.5–57.8 | 87.5% |
| structural joins (all gold) | 200 | 13.5% (27) | 9.5–18.9 | 13.5% |
| commit | 40 | 67.5% | 52.0–79.9 | 67.5% |
| pr-id | 40 | 0% | 0–8.8 | 0% |
| pr-free | 40 | 0% | 0–8.8 | 0% |
| comment-review | 40 | 0% | 0–8.8 | 0% |
| deploy | 40 | 0% | 0–8.8 | 0% |

All 269 gold focals: 61 (22.7%), floor 26.4%. Disputed families, reported apart: ticket 17/24 (floor 70.8%), chat-id 11/40 (floor 0%), chat-free 14/40 (floor 47.5%), pr-id 0/2, pr-free 0/12.

| Scope | v2.3-dev | v2.4-dev |
|---|---|---|
| all gold focals | 79/313 (25.2%), floor 22.0% | 61/269 (22.7%), floor 26.4% |
| judgement headline | 52/113 (46.0%), floor 37.2% | 34/69 (49.3%), floor 63.8% |
| judgement, weighted balanced | 28.8% | 24.1% |
| structural joins | 27/200 (13.5%), floor 13.5% | 27/200 (13.5%), floor 13.5% |

The shift comes from the fixture, not the linker: the judgement sample shrank because 210 chat and ticket labels are disputed as stale and 82 more replies are disputed until they are relabelled under guide v2, and the joins are unchanged because the baseline emits no structural edge. With every reply out, the remaining chat gold is roots only, most of them `none`, which is why the do-nothing floor rose to 63.8%. An earlier v2.4-dev run that still counted the 82 guide-v1 replies as gold gave 37/85 (43.5%) on the judgement headline and 64/285 overall; it is superseded. No column is a linker gain.

The baseline clears its floor only on chat-id. It does no better than doing nothing on ticket, scores below the floor on chat-free and on the judgement headline, and on the structural strata matches the floor exactly.

The baseline emits no `contains`, `child_of` or `ships` edges, which is why it scores exactly the floor on every structural stratum. The v2.2 figures (86/316, 58/116, 28/200) came from a different corpus with unbound judgement labels and are superseded. To reproduce v2.4-dev, run the commands under [Run it](#run-it) with `--approach baseline --dry`.
