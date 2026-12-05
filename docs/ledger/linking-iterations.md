# Linking iterations (overnight loop, 2026-12-05)

Owner: linker-loop thread. Approach code: `packages/ledger/bench/linking/approaches/trail/`. Evaluation tools (gold-aware, outside `approaches/` so the isolation test holds): `bench/linking/trail-dev/`. Every experiment is one row in `trail-dev/iterations.jsonl`.

**95% is not demonstrated, and nothing here is held-out evidence.** Every number is one repeat on dev, in-sample: dev is where the approach was designed, so these are optimistic until a gated test run. Only dev splits are read and `LEDGER_OPEN_CONFIRM` stays unset.

Metric: per-event D1 from `arena/event-score.ts`, per stratum with n and a two-sided 95% Wilson interval. Benchmark v2 is scored by its own report (`corpora/v2/report.ts` on #1299), which prints the do-nothing floor beside every number. The L tiers are scored by `trail-dev/report.ts`. Both reject a run file outright if a row failed, a focal is missing, duplicated or unexpected, `failedCalls` is not a non-negative integer, the file is malformed, or no `completed` spend receipt matches the file's SHA-256. Cost is the spend ledger's figure, not summed row charges.

Run files and receipts are pinned on `hoplite/linking-trail--results` @ `2a3571b9` (this loop) and `b47691a1` (E1–E3). Reproduce a row:

```sh
git fetch origin hoplite/linking-trail--results
git checkout origin/hoplite/linking-trail--results -- packages/ledger/bench/linking/results/arena
cd packages/ledger
# L tiers, on this branch
bun bench/linking/trail-dev/report.ts L3 bench/linking/results/arena/trail/trail.judged-L3-dev-live-r1-2026-12-05T03-24-25-602Z-96c79099-3e7b-4e43-933b-fc81cf1ec00e.json
# v2.2-dev, on #1299 @ 93db9da6 with this branch's approaches/trail copied in
bun bench/linking/corpora/v2/report.ts bench/linking/results/arena/trail/trail.judged-V2-dev-live-r1-2026-12-05T03-20-49-926Z-05198e1e-0cfa-4a98-888e-d4d0db4457a6.json
# a new run (judged variants need TYPESAFE_API_KEY)
bun bench/linking/arena/run.ts --approach trail --variant cues --tier V2 --split dev --dry
```

## Variants

| Variant | What it does | Status |
|---|---|---|
| `cues` | Deterministic joins and relation rules only, no judge, $0 | Accepted code path |
| `judged` | `cues`, then one Jev listwise pick for chat, sessions and PRs with no firm cue (bar 0.5) | Accepted code path |
| `threaded` | `judged` with thread-root inheritance and a 14-day channel window | Experiment |
| `dev-fit` | `threaded` plus four rules chosen by reading dev misses: ticket judge at bar 0.9, a bare chat `#N` accepted when only one PR has that number, a PR with a structural edge skips the judge, and PR titles in the judge input | **Dev-fitted experiment. Does not count.** The rules are frozen in this commit; they need a split not used to choose them, more than one repeat, and an ablation on judgement-only gold before they count |

## Benchmark v2.2-dev (withdrawn, debugging fixture only)

The benchmark owner has withdrawn every score on v2.0–v2.2: v2 is a debugging fixture until its as-of membership, deploy-timing and label-provenance fixes pass both auditors at an exact head. v2.3-dev rebuilds commit rows from push events, places deploys at completion time and relabels judgement gold, so the numbers below are kept only as a record of what the joins did on v2.2 and are not evidence of anything.

#1299 @ `93db9da6` (v2.2-dev; `8b128126` adds only a base merge and the same `failedCalls` check). Commit rows are push rows with the delivering push's time and ref, PR-opened rows carry opening-time title, body and base, and `contains` gold covers only commits pushed by opening. 316 gold focals; the 57 disputed labels are reported apart. Chat and tickets are synthetic. The benchmark is still under audit, so every number is provisional. Same-linker before/after, one repeat each:

| Stratum | n | do-nothing floor | `cues` @ 8425909c | `cues` (this head) | `judged` | `dev-fit` (experiment) |
|---|---|---|---|---|---|---|
| commit | 40 | 65.0 | 97.5 (87.1–99.6) | 100 (91.2–100) | 100 (91.2–100) | 100 (91.2–100) |
| PR ID-bearing | 40 | 5.0 | 60.0 (44.6–73.7) | 90.0 (76.9–96.0) | 87.5 (73.9–94.5) | 90.0 (76.9–96.0) |
| PR ID-free | 40 | 5.0 | 97.5 (87.1–99.6) | 97.5 (87.1–99.6) | 87.5 (73.9–94.5) | 97.5 (87.1–99.6) |
| comment/review | 40 | 0 | 100 (91.2–100) | 100 (91.2–100) | 100 (91.2–100) | 100 (91.2–100) |
| deploy | 40 | 0 | 97.5 (87.1–99.6) | 100 (91.2–100) | 100 (91.2–100) | 100 (91.2–100) |
| ticket (synthetic) | 36 | 69.4 | 69.4 (53.1–82.0) | 69.4 (53.1–82.0) | 69.4 (53.1–82.0) | 77.8 (61.9–88.3) |
| chat ID-bearing (synthetic) | 40 | 0 | 57.5 (42.2–71.5) | 57.5 (42.2–71.5) | 87.5 (73.9–94.5) | 92.5 (80.1–97.4) |
| chat ID-free (synthetic) | 40 | 55.0 | 55.0 (39.8–69.3) | 55.0 (39.8–69.3) | 82.5 (68.1–91.3) | 75.0 (59.8–85.8) |
| **overall** | 316 | 24.4 | 79.4 (74.6–83.5) | 83.9 (79.4–87.5) | 89.6 (85.7–92.5) | 91.8 (88.2–94.3) |
| structural joins (5 strata) | 200 | 15.0 | 181 | 195 | 190 | 195 |
| judgement headline (ticket, chat) | 116 | 40.5 | 60.3 (51.3–68.8), 70/116 | 60.3 (51.3–68.8), 70/116 | 80.2 (72.0–86.4), 93/116 | 81.9 (73.9–87.8), 95/116 |
| judgement-only gold class | 29 | 0 | 0 | 0 | 12 (41.4, 25.5–59.3) | 16 (55.2, 37.5–71.6) |
| Ledger spend / p95 | | | $0 / 0.7 s | $0 / 0.7 s | $0.011 / 0.7 s | $0.009 / 0.7 s |

By gold class (`cues` → `judged`): no-link 77/77 → 76/77, structural-only 188/206 → 193/206, mixed 0/4 → 2/4, judgement-only 0/29 → 12/29.

Reading it:

- **The +14 from 8425909c to this head is all joins at $0** (pr-id 24 → 36, commit and deploy +1). They come from documented rules, not dev misses: a PR opened onto another open PR's head branch `refs` it; a ticket key `implements` only from a PR title or after a closing word and `refs` from a bare body mention; deploy and commit text references are `refs`, or `touches` when a deploy names several PRs; a squash-merge commit titled `… (#N)` `implements` PR N; and a deploy that ships a PR still keeps text references to other PRs. Judgement did not move.
- **Without the judge, ticket and chat ID-free sit exactly on their do-nothing floors.** The judge clears the floor on chat (chat ID-free 55.0 → 82.5) but not on tickets (69.4, the floor). Judgement-only gold is 12/29 judged. That is where the remaining work is, and it is all synthetic text: only 33 of 316 dev focals depend on judgement.
- `judged` loses 4 PR ID-free and 1 PR ID-bearing focals versus `cues`: the PR judge adds an `implements` to a PR whose gold has none. `dev-fit` avoids that by skipping the judge when a PR already has a structural edge, which is one of the rules that cannot count yet.
- Remaining joins: 4 PR ID-bearing misses and 1 PR ID-free.

### What the structural join reads

The joins use only fields present on the event at its own time, from the production extractor (`src/links/structural.ts`, `src/links/branches.ts`): a commit push's `data.branch` (the ref at push time) and `data.sha`; a PR-opened event's `data.headRef` and `data.baseRef`; a PR-merged event's `data.mergeCommitSha`; a deploy's `data.sha`; and a comment's subject path. A commit is `child_of` the one live PR whose head branch matches its push ref, in the same repo, within 7 days. A PR `contains` a commit only through that edge, so only commits pushed before the focal's time on the PR's opening head ref count. It never reads a final PR commit list, membership after a force-push, or an edited title or body: trail sees only the as-of rows the arena gives it. Whether those rows are themselves point-in-time is the benchmark's job: v2.1 rebuilt them from final PR state, v2.2 does not.

### v2.1-dev (withdrawn as gate evidence, kept for comparison)

#1299 @ `58fd1084`. Its commit rows were rebuilt from the PR's later commit list and head ref and backdated, so it is reported both ways. `cues` at this head: 79.7% (74.9–83.8) with those rows, 56.2% (50.7–61.6) without (pr-id 72.5 → 0, pr-free 92.5 → 0, commit 97.5 → 77.5; other strata unchanged). The PR strata on v2.1 were never evidence. The earlier "chat-id 35 → 52.5, chat-free 40 → 57.5" claim compared against the fake-judge baseline (a different approach); those strata did not change with the structural commit.

## L tiers (development only)

`cues`, same linker before and after, $0 dry:

| Tier | n | `cues` @ 8425909c | `cues` (this head) | `judged` (this head) | Ledger spend | p95 |
|---|---|---|---|---|---|---|
| L1 | 93 | 57.0 | 57.0 | 79.6 (70.3–86.5) | $0.0014 | 126 ms |
| L2 | 747 | 22.2 (as-of 45.5) | 22.2 (as-of 45.5) | 29.3 (26.2–32.7), as-of 46.9 | $0.017 | 282 ms |
| L3 | 699 | 72.2 | 65.5 | 85.0 (82.1–87.4) | $0.023 | 151 ms |

- **L1, both gold sets and with and without the twin and follow-up focals.** #1298 @ `5e12d7ce` (pending, not merged) promotes the four abandoned twins' `implements`, requires the follow-ups' `refs`, and labels the four deploy rows `ships`. Scored by merging it into a scratch tree of this head; "without" drops the 8 focals `pull/510[0-3]3` and `pull/510[0-3]5` (`TRAIL_WITHOUT='/pull/510[0-3](3|5)$'`). One repeat, n = 93, in-sample:

  | Variant | base gold | base, without | #1298 gold (pending) | #1298, without |
  |---|---|---|---|---|
  | `cues` | 57.0 (46.8–66.6) | 57.6 (47.0–67.6), n 85 | 64.5 (54.4–73.5) | 65.9 (55.3–75.1), n 85 |
  | `judged` | 79.6 (70.3–86.5) | 87.1 (78.3–92.6), n 85 | 94.6 (88.0–97.7) | 94.1 (87.0–97.5), n 85 |

  Under #1298 gold the deploy rows go 0/4 → 4/4 and PR ID-bearing 2/6 → 6/6; the remaining `judged` misses are 4 PR ID-free and 1 chat ID-free. The lower bound is under 0.90 on any reading, and n = 93 cannot show 95% per stratum.
- **L2:** gold has only `discusses`, `implements` and `touches`. It predates structural relations, so every correct `child_of` (185 commits, gold `implements`), `contains` (79 PRs) and `ships` (22 deploys) counts as wrong. With structural decisions stripped, analysis only, the same run scores 36.8. L2 cannot measure a linker that emits joins; it needs its gold rebuilt under v2's rules, or retirement.
- **L3 −6.7:** 47 PRs whose body says "Implements the change described in VSP-104" without the key in the title. L3 gold says `implements`; v2.2's rule (a) says a bare body mention `refs`. The two benchmarks disagree and I followed v2.2's documented rule. Not fitted either way.

### Thread-reply acknowledgements and release lists (analysis, $0, no code change)

Replays of the stored `judged` L3 and L2 runs (`judged` @ 7685311a), re-scored with the decisions of thread replies replaced. Analysis only: each variant below was shaped by reading L3 dev replies, so none of it counts, and none is in a variant.

| Reply rule (replies with no cue only) | L3 D1 (n 699) | L3 gained / lost | L2 D1 (n 747), as-of | L2 lost |
|---|---|---|---|---|
| `judged` as stored | 594 (85.0) | | 219 (29.3), 350 | |
| inherit the root's single link (the frozen `threaded` rule, approximated) | 566 | 15 / 43 | 213, 344 | 6 |
| inherit the thread's latest single link | 568 | 17 / 43 | 213, 344 | 6 |
| inherit the latest link only when the judge linked nothing | 602 (86.1) | 8 / 0 | 213, 344 | 6 |

- **Blanket inheritance loses.** All 43 L3 losses are replies whose gold differs from the root's, and the judge already gets them right from their own text. The documented rule "a reply continues the thread's topic unless it clearly switches" does not hold for the root: threads switch topic and replies follow the newer one.
- **The two golds disagree on acknowledgements.** In L2, 33 of 54 short replies (≤ 9 words) carry no gold while their root does (for example "can you share a screenshot?" under a thread that `discusses` a ticket); in L3, short replies in topical threads carry the topic's gold. No reply rule can satisfy both, so I left `judged` unchanged. This needs a gold ruling: does a content-free reply in a topical thread `discusses` the thread's topic or carry no link?
- **Release lists.** "Deploying these together: A; B; C" already splits into parts, and each part gets its own pick; the 2 L3 misses each have one part picked in the wrong item. Of L2's 22 deploy misses, 16 list PR ids and fail only because L2 gold has `touches` where the linker emits `ships`; the other 6 list change titles that the linker matches to tickets while gold names the PRs, and those rows would still fail on `ships`. A rule mapping a release-note line to the PR implementing the matched ticket therefore cannot move any current dev score, so it is not built until a benchmark with as-of deploy gold (v2.3) can measure it.

The E3 numbers (L1 82.8, L3 88.4, L2 69.2; pending gold 94.6 and 74.0) were measured at `6a83c75a`, before structural edges. They are stale and kept only in the experiment log.

## Spend

Spend ledger totals for every trail run in this loop: $0.140 (this branch $0.083, the v2.1 scratch tree $0.038, the v2.2 scratch tree $0.019). Including other slugs in the same ledgers, $0.187. The cap is $1.50 per slug, $15 for this thread and $30 in total.

## Design

1. **Cues (free).** The production extractor's proposals (`runsOf`: closing words, branch keys, SHAs, session payloads, URLs, keys) plus exact title lines in deploy or release notes, `Revert`/`Back out`/`Roll back` matched to the earlier PR by weighted Jaccard, and the stacked-PR base join. A bare `#N` in chat is ambiguous (several repos, lockers), so it only pins a candidate for the judge.
2. **Relations.** Structural joins keep the resolver's relation at exact level: a comment is `child_of` its PR, a commit is `child_of` the PR open on its push ref, a PR `contains` those commits, a deploy `ships` the PR whose merge SHA it built, and a stacked PR `refs` its base PR. Text references: chat `discusses`, or `touches` when it names several items; session `discusses`; a PR `implements` a ticket named in its title or after a closing word and otherwise `refs` it; PR to PR `refs`, or `touches` for a release-note list; a deploy `refs` one PR it names and `touches` several; a commit `refs`, except a squash title `(#N)`, which `implements` PR N; a ticket `refs`.
3. **Level.** Links from chat and sessions are work-level; GitHub-sourced links stay exact.
4. **Semantic stage** (only when no firm cue exists, for chat, sessions and PRs). The unit is the message plus its thread so far and up to three recent channel roots. A bge-small embedding shortlist keeps 6 work items from the as-of view, with the thread root's cue targets pinned. One Jev listwise call picks one or none, with a generic domain document. A pick needs p > p(none) and p ≥ 0.5.

## Research note

Sources fetched and checked 2026-12-05.

- **Retrieve, then rerank; recall bounds accuracy.** BLINK ([arXiv 1911.03814](https://arxiv.org/abs/1911.03814)). A reranker cannot recover what retrieval missed, so shortlist recall is measured on its own.
- **Closed candidate lists and kind constraints.** GENRE ([arXiv 2010.00904](https://arxiv.org/abs/2010.00904)); ReFinED ([arXiv 2207.04108](https://arxiv.org/abs/2207.04108)).
- **"None" is a first-class answer** ([JASIST](https://dl.acm.org/doi/abs/10.5555/3204593.3204603)).
- **Domain knowledge in the input.** Ditto ([arXiv 2004.00584](https://arxiv.org/abs/2004.00584)); Peeters et al. ([arXiv 2310.11244](https://arxiv.org/abs/2310.11244)).
- **Non-textual signals carry thin text.** Hybrid-Linker ([doi](https://doi.org/10.1109/icsme52107.2021.00030)); DeepLink ([doi](https://doi.org/10.1016/j.jss.2019.110406)).
- **Conversation structure.** Kummerfeld et al. ([P19-1374](https://aclanthology.org/P19-1374/)); Chatterjee et al. ([doi](https://doi.org/10.1145/3379597.3387493)).
- **Hybrid retrieval.** Anthropic Contextual Retrieval ([post](https://www.anthropic.com/news/contextual-retrieval)); Cursor ([post](https://cursor.com/blog/semsearch)).
- **Keep it simple and single-call.** Anthropic ([post](https://www.anthropic.com/engineering/building-effective-agents)); Cognition ([post](https://cognition.com/blog/dont-build-multi-agents)).
- **Evaluate by error analysis, fit thresholds on held-out data.** Hamel Husain ([FAQ](https://hamel.dev/blog/posts/evals-faq/)), OpenAI ([guide](https://developers.openai.com/api/docs/guides/evaluation-best-practices)), conformal risk control ([arXiv 2208.02814](https://arxiv.org/abs/2208.02814)).

## Experiments

All rows: one repeat, dev, in-sample, base gold unless marked. E0–E3 were measured at `6a83c75a` and are superseded.

| ID | Change | L1 | L3 | L2 | v2 | Verdict |
|---|---|---|---|---|---|---|
| E0 | baseline | 68.8 | 43.3 | 18.2 | — | — |
| E1 | cues only, no judge | 59.1 | 70.5 | — | — | component |
| E1b | release-note title ties resolve to the PR | 61.3 | 72.2 | — | — | component |
| E2 | + judged semantic stage | 79.6 | — | — | — | superseded |
| E3 | chat `#N` pinned not accepted; revert Jaccard | 82.8 | 88.4 | 69.2 | — | superseded (pre-structural) |
| E3′ | E3 on pending gold (#1298 L1, `goldAsOf` L2) | 94.6 | — | 74.0 | — | superseded |
| E4 | cues + `child_of`, `contains`, `ships` (8425909c) | 57.0 | 72.2 | 22.2 | v2.1 80.0 / 57.5 without rebuilt rows; v2.2 79.4 | joins; rerun-only for L1 (file rewritten by a formatter after its receipt) |
| E5 | cues + documented relation rules and the stacked-PR join | 57.0 | 65.5 | 22.2 | v2.2 83.9 | joins only; L3 −6.7 is the body-mention gold conflict |
| E5j | E5 + judge | 79.6 | 85.0 | 29.3 | v2.2 89.6 | current `judged` |
| E5x | `dev-fit` | — | — | — | v2.2 91.8 | experiment, does not count |

## Gold issues sent to the coordinator

1. L1 follow-up PRs: `pr→pr` gold dropped for the regression orgs. Already gold in #1292.
2. L1 regression twins: identical titles, different gold. Adjudicated in #1298.
3. L2: about 165 dev events whose gold target is not visible at the event's time. Ruled: score as-of.
4. L1 deploys: gold `touches`, production `ships` (4 events). Label kept for now; the linker emits `ships`.
5. L2 gold has no structural relations, so it scores every correct join as wrong (see L tiers).
6. A ticket key in a PR body: L3 gold says `implements`, v2.2 rule (a) says `refs` (47 L3 PRs, 44 L2 PRs). The linker follows v2.2.
