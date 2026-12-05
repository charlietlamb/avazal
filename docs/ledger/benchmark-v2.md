# Benchmark v2 for event linking

Benchmark v2 replaces the small synthetic L1 set as the yardstick for the 95% per-event D1 target in [the linking program](linking-program.md). It is scored with the committed D1 scorer (`bench/linking/arena/event-score.ts`) and runs through the arena like every other tier. The research it follows is in [benchmark-v2-research.md](benchmark-v2-research.md).

All chat and tickets are synthetic (written by a model), and are labelled synthetic everywhere they appear. No real Autumn Slack is in v2 yet.

## Releases

| Version | Split | Focals (gold + disputed) | Events in world | Gold links | Paid spend |
|---|---|---|---|---|---|
| v2.0-dev | dev | 319 | 2,639 | 1,744 | $0 |
| v2.1-dev | dev | 315 | 2,639 | 1,693 | $0 |
| v2.2-dev | dev | 316 + 57 | 2,973 | 2,158 | $0 |

v2.0 and v2.1 are withdrawn as gate evidence: their blind packets showed events after the focal, their report gave credit to failed or missing rows, and their GitHub rows were rebuilt from final PR state (see [As-of input](#as-of-input)). No v2.0 or v2.1 number counts.

### v2.2-dev focals per stratum, by gold class

A focal's gold class says what it takes to get it right. An edge is a **join** when its relation is `contains`, `child_of` or `ships`, when the focal's own text names the target (a `#N`, PR URL or ticket key the production resolver reads), or when it is a PR's `refs` to the PR whose head branch is its base branch. Every other edge is **judgement**. A focal is `no-link`, `structural-only` (all edges are joins), `mixed`, or `judgement-only`. The class is computed by `gold-class.ts` and printed by the report.

| Stratum | Focals | no-link | structural-only | mixed | judgement-only | Judgement-dependent |
|---|---|---|---|---|---|---|
| commit | 40 | 26 | 14 | 0 | 0 | 0 |
| pr-id | 40 | 2 | 36 | 2 | 0 | 2 |
| pr-free | 40 | 2 | 37 | 1 | 0 | 1 |
| comment-review | 40 | 0 | 40 | 0 | 0 | 0 |
| deploy | 40 | 0 | 40 | 0 | 0 | 0 |
| ticket (synthetic) | 36 | 25 | 0 | 0 | 11 | 11 |
| chat-id (synthetic) | 40 | 0 | 39 | 1 | 0 | 1 |
| chat-free (synthetic) | 40 | 22 | 0 | 0 | 18 | 18 |
| **all** | 316 | 77 | 206 | 4 | 29 | 33 |

Only 33 of 316 dev focals depend on judgement, and every one of them is in synthetic chat or tickets. The test split is built the same way, so it will have the same shape. The lower-bound ≥ 0.90 criterion can barely be met for judgement on 33 focals (a perfect 33/33 gives a one-sided lower bound of 0.913, and one miss drops it below 0.90). A judgement claim needs more judgement-dependent focals per stratum, which means real chat. This is stated as a limit, not solved here.

## What the gate is

- **A stratum whose gold is the same join the production resolver runs is not evidence of linking accuracy on its own.** Commit, PR, comment-review and deploy are structural-join checks (`JOIN_STRATA` in `spec.ts`). They catch regressions in joins, and the report keeps them out of the judgement headline.
- **The judgement headline** is ticket, chat-id and chat-free. The weighted score uses only these strata, and balances focals with and without gold so that abstaining scores 0.
- **Every reported number prints the do-nothing floor beside it**: the score of a run that emits nothing for every focal. A stratum result is evidence only where it clears its floor.
- **Disputed labels are kept and reported** as their own family (`disputed:<stratum>`), never silently dropped and never in the gold headline.

## Run it

```sh
cd packages/ledger
bun run arena --approach <slug> --tier V2 --split dev          # live with TYPESAFE_API_KEY, --dry for the fake judge
bun bench/linking/corpora/v2/report.ts <arena result json>    # per stratum, per gold class, judgement headline, joins, disputed; each with Wilson and Clopper-Pearson intervals and the do-nothing floor
```

`arenaTier("V2", "dev")` returns `{ world, focals, familyOf }`; `familyOf(focal)` is the stratum, or `disputed:<stratum>` for a disputed label.

**Scoring rules** (`score.ts`). A run's rows must be exactly the focal set: a missing, extra or duplicate row rejects the whole run file. A failed row, or a row with any failed call, is wrong under every measure. Both rules come from `healthyDecisions` and `goldOfWorld` in `arena/event-score.ts` (shared with the program's event report, not copied). A run where every row fails scores 0.

## Sources

- **Avazal's own GitHub history** (`charlietlamb/avazal`, 2026-10-18 to 2026-12-04): 1,211 PRs and 3,079 commits from the existing snapshot (`corpora/avazal/snapshot`); the PR comments in it; inline review comments (`corpora/v2/raw/review-comments.jsonl`); deploy-server, deploy-web and desktop-release workflow runs (`corpora/v2/raw/*.jsonl`, run metadata only); and as-of history (`corpora/v2/raw/pr-history.jsonl`, `raw/edited-reviews.json`, built by `history-build.ts`, see below).
- **Synthetic chat and tickets.** Four batches of 8 concurrent real merged PR trails each were given to Claude Opus 5.5 with [GENERATE.md](../../packages/ledger/bench/linking/corpora/v2/GENERATE.md). Each returned about 100 Slack-style messages and 10 Linear-style tickets, with its intended links (`generated/dev/batch-*.json`): 392 messages, 39 tickets. Tone is from the brief, not from real Slack: no history-reading Slack connection exists yet.
- **Public sources** (Lean Zulip and mathlib4, public Jira and Apache PRs) are not used yet.

## As-of input

Every row the linker sees must carry only what an observer had at that row's own time. The rule is decided from what production receives: a push webhook carries the commit, its message and author and the ref pushed to; a PR-opened webhook carries the title, body, head ref and base ref as they are at opening.

1. **Commit rows are push rows.** A commit becomes visible at the first push whose tip is that commit or a later commit in the PR's commit chain. Push times come from GitHub's repository activity log (`GET /repos/{owner}/{repo}/activity`: every push, force-push and branch creation since the repo began, with before/after SHAs, ref and time). The row carries `sha`, message, author and the ref of that push, nothing from the PR. Using a later commit's push makes the time an upper bound on when the commit was pushed, so a row is never earlier than its real visibility. Of 3,079 commits, 3,033 have such a push; the 46 with none (pushed only inside a later force-pushed history, or to a branch the log no longer links) are dropped. In dev, all 956 commit rows moved later than their authored date. `authoredDate` is no longer used for anything a linker sees.
2. **PR membership is as of the focal.** A PR-opened focal `contains` only commits whose push is at or before the opening; later commits are `child_of` the PR from their own push row. The PR-opened row no longer carries the final file list or commit list. In dev, `contains` gold went from 778 to 669 edges; 667 survive into the built world (two belong to PRs whose opening focal is excluded). Commits added by force-push after opening appear only from that push.
3. **Opening-time text.** Titles use the title before the first rename after opening (GitHub `RenamedTitleEvent`; 34 PRs renamed, 11 in dev). Bodies use the original text from the edit history (`userContentEdits`, whose oldest entry is stamped at creation): 222 PR bodies differed at opening, 91 in dev, all recovered. Base refs use the ref before the first `BaseRefChangedEvent` (33 PRs). PR comments use their original text: 149 edited comments, all recovered. Comment and review rows show the PR title as it was at their own time. Where opening text cannot be recovered the focal is excluded as hindsight-exposed; that count is 0 in this release.
4. **Review comments.** The REST API gives no edit history for inline review comments, only `updated_at`, which also moves on reactions and resolution. A review comment updated more than a minute after it was posted is dropped as possibly edited: 75 of 450.
5. **Guard.** A comment or review naming a PR number newer than every PR open at the time is dropped as hindsight. After recovering original text this guard drops none in dev.

Tests: every commit row's time and ref equal its delivering push (`v2.test.ts`, "as-of events"); a PR-opened row has no `files` or `commits` and shows its pre-rename title; a PR-opened focal's `contains` edges point only at commits pushed at or before it; every gold edge points at a subject visible before its focal.

## Gold rules

1. **As-of.** Each event is scored at its own time with only what existed then. A link whose target does not exist yet belongs to the later endpoint and points back at the earlier one: a commit pushed after the PR opened is `child_of` the PR; a ticket created after its PR opened `refs` the PR instead of being implemented by it.
2. **Structural gold** (`source: structural`): PR comment and review `child_of` PR; deploy run `ships` the merged PR whose merge commit it built, for any run conclusion; `#N` or PR URLs in a PR body, commit message or comment `refs` that PR when it is already open. Half of the PR bodies that cite other PRs have the reference stripped, picked by hash, so `pr-free` holds real cross-PR links without an identifier.
3. **Ticket keys (rule a).** A ticket key visible in a GitHub event's text is a link to that ticket when the ticket already exists: `implements` when it is in a PR's title, `refs` anywhere else. Generated tickets reuse the plan keys the real PRs name (SC-0 to SC-14) and new AVZ keys, so real text naming SC-3 or SC-6 now carries that gold. A key whose ticket is not yet visible carries nothing.
4. **Stacked PRs (rule b).** A PR opened onto another open PR's head branch `refs` that PR. The base ref is in the PR-opened payload, so this is a join.
5. **PR implements a ticket (rule c).** An `implements` edge stands only if evidence visible as of the PR's opening supports it: the PR names the key (rule a), or both blind labelling families, given only the as-of window, independently pick that ticket from the PR's text and the visible chat. Otherwise the edge is disputed, not gold. Generator knowledge alone is never enough.
6. **Generator gold** (`source: generator`, confidence 0.8, 0.5 for `ask`): the generator's intended links for chat and tickets, checked against the as-of rule at build time. A label becomes gold only when both blind families agree with it exactly (`generator+llm`, confidence 0.95, 0.8 for `ask`).
7. **`ask`** means a careful teammate with the as-of view could not tell which work is meant. Abstaining is correct and any link is wrong.

These rules live in `github.ts`, `corpus.ts` and `review.ts` and run on every split; test and confirm get them through code, without anyone opening those splits. They were decided from `link-model.md` and the resolver, without looking at any linker's output.

### Gold changelog (v2.1-dev to v2.2-dev, dev)

| Change | Cause | Edges or focals, by stratum |
|---|---|---|
| Added ticket `implements`/`refs` | rule a | 113 edges on structural labels (commit 32, comment-review 62, pr-id 13, deploy 6) and 20 on generator PR labels (pr-id 7, pr-free 13) |
| Added stacked `refs` | rule b | 1 (pr-free) |
| PR `implements` checked by both blind families | rule c | 21 edges: 20 confirmed, 1 disputed (pr-id); 6 of the 21 are named in text |
| `contains` restricted to commits pushed by opening | as-of input 2 | 778 → 669 |
| Commit rows retimed to their push | as-of input 1 | 956 dev rows later; 46 commits dropped across all splits |
| Opening title, body, base and comment text | as-of input 3 | 11 titles, 91 bodies, 2 bases in dev |
| Edited review comments dropped | as-of input 4 | 75 |
| Bot focals capped at 10 per stratum, human inline review comments added | sampling | comment-review: 30 human, 10 bot (was 36/40 Vercel bot) |
| Disputes kept as a family | label quality | 84 disputed labels (23 awaiting relabel, see Label quality), 57 released as `disputed:*` |

Any score movement from these is a label correction, not a linker gain.

## Label quality

Every label records `source`, `confidence`, `status` (`gold`, `disputed` or `invalid`) and a note (`label.ts`).

- **As-of blind packets.** `blind.ts` (with `blind-packets.ts`) cuts the focals into a few streams ordered by time. Each packet holds one focal plus only the events since the previous packet, up to and including the focal, so a labeller who reads in order sees exactly the as-of window and nothing later. A test checks that no packet holds an event after its focal. PR-opened focals get their own stream for rule c.
- **Did the old leak matter?** The earlier packets showed later events in 428 of 431 packets. On the 84-focal sample both models relabelled from as-of packets: Sonnet agreed with its earlier labels on 78/84 (92.9%), and Sol on 78/84 (92.9%) (verdict and target set, since the old labels had no relations). Both are under 97%, so all 431 dev chat and ticket focals were relabelled by both families on as-of packets. The leaky labels are kept in `labels/leaky/` for this record and are not read.
- **Agreement (v2.2-dev, exact verdict, target set and relation).**

  | Pair | Chat and tickets (431) | PR implements (42) |
  |---|---|---|
  | generator vs Claude Sonnet 5.5 | 384 (89.1%) | 40 (95.2%) |
  | generator vs GPT-6.2 Sol | 393 (91.2%) | 40 (95.2%) |
  | Sonnet vs Sol | 388 (90.0%) | 38 (90.5%) |

  The agreement table counts the labels made before the last as-of text fix. That fix changed the opening titles and bodies of seven PRs (30, 179, 182, 266, 361, 366, 395), so 14 packets changed. The labels for those 14 focals, plus 9 more whose blind labels point at one of those PRs, are moved to `labels/leaky/superseded-*.json`. A label that needs blind confirmation and lacks a label from either family is disputed, never gold, so these 23 are disputed until both families relabel them on the current packets.

  A label is gold only when both families agree with it exactly; any disagreement or missing blind label marks it disputed. 84 labels are disputed (chat-free 67, chat-id 8, ticket 3, pr-id 3, pr-free 3), 23 of them awaiting relabel. They stay in the corpus, are reported as `disputed:<stratum>`, and are listed in `labels/queue.json` for adjudication.
- **Adjudication.** A decision in `labels/adjudication.json` (`{ focal, verdict, links, by }`) is checked before it becomes gold: every target must be visible as of the focal, a `link` needs at least one link and `none` or `ask` none. A failing decision throws.
- **Known limits.** The chat is written by one family (Claude) and checked by two, so Claude-based linkers may still find its style easier. Disputed chat-free is the hardest chat, so chat-free gold is optimistic until it is adjudicated.

## Splits and sealing

| Split | Window (UTC) | Status |
|---|---|---|
| dev | 2026-10-18 to 2026-11-20 | Open |
| test | 2026-11-21 to 2026-11-28 | Held for gated measurement |
| confirm | 2026-11-29 to 2026-12-04 16:00 | Sealed, following `bench/linking/confirm/` |

Buffers are one day rather than two weeks, because Avazal's history spans seven weeks. Every trail (a PR with its commits, comments, deploys, chat and tickets) must fall wholly inside one window. The coordinator approved this on 2026-12-05.

**What is sealed.** Building any test or confirm corpus, structural half included, goes through `requireOpen` (`held.ts`). It needs that split's held directory, which exists only in the benchmark thread and is git-ignored. Confirm also needs the holder's opt-in (`LEDGER_OPEN_CONFIRM`). Generated chat and tickets, their labels and the blind labels for test and confirm live only under `held/`.

**What is not sealed.** The raw GitHub inputs for all windows are committed (snapshot, review comments, deploy runs, as-of history), and so is the code that turns them into structural gold. Anyone willing to rebuild the join by hand can reconstruct test and confirm structural gold. That is acceptable only because structural strata are join checks, not judgement evidence. The judgement half of test and confirm is sealed.

## Release sampling

`release.ts` takes up to 40 gold focals per stratum, at most 5 per trail or thread and at most 10 from automated accounts (bots, Vercel, GitHub Actions), ranked by a hash of the event key. Disputed labels are sampled the same way into their own family. Stratum weights are in `spec.ts`. They are frozen once test is first measured.

## Baseline

The arena `baseline` with the fake judge (`--dry`, no spend) on v2.2-dev. D1 with the do-nothing floor beside it:

| Scope | n | D1 | Wilson 95% | Do-nothing floor |
|---|---|---|---|---|
| **judgement headline** (ticket, chat-id, chat-free) | 116 | 50.0% | 41.1–58.9 | 40.5% |
| weighted judgement, balanced | | 31.9% | | 0% |
| structural joins | 200 | 14.0% | 9.9–19.5 | 15.0% |
| all gold | 316 | 27.2% (86) | 22.6–32.4 | 24.4% |
| commit | 40 | 65.0% | 49.5–77.9 | 65.0% |
| pr-id | 40 | 0% | 0–8.8 | 5.0% |
| pr-free | 40 | 5.0% | 1.4–16.5 | 5.0% |
| comment-review | 40 | 0% | 0–8.8 | 0% |
| deploy | 40 | 0% | 0–8.8 | 0% |
| ticket | 36 | 69.4% | 53.1–82.0 | 69.4% |
| chat-id | 40 | 35.0% | 22.1–50.5 | 0% |
| chat-free | 40 | 47.5% | 32.9–62.5 | 55.0% |
| no-link class | 77 | 83.1% | 73.2–89.9 | 100% |
| structural-only class | 206 | 6.3% | 3.7–10.5 | 0% |
| mixed class | 4 | 25.0% | 4.6–69.9 | 0% |
| judgement-only class | 29 | 27.6% | 14.7–45.7 | 0% |

Disputed families, reported apart: chat-free 6/40 (floor 17/40), chat-id 2/8, ticket 1/3, pr-id 0/3, pr-free 0/3.

The baseline sits at or below the floor everywhere except chat-id and the judgement-only class, so it shows almost no linking. The near-zero PR, comment and deploy strata are a **linker gap, not missing gold**: the baseline emits no `contains`, `child_of` or `ships` edges, and the production linker had none until the linker loop added them. Even an oracle that emitted production's as-of structural links would score pr-id about 1/40 and pr-free and deploy 0/40, because the linker had no `contains` or `ships` edge at all.

**Reproducing the number.** The dry baseline is deterministic for a given corpus. The 28.3% (v2.0) and 27.9% (auditors, v2.1) figures came from different corpora, before the ticket-key and as-of changes, and are superseded. To reproduce v2.2-dev, run the two commands under [Run it](#run-it) with `--approach baseline --dry`.
