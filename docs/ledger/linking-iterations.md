# Linking iterations (overnight loop, 2026-12-05)

Owner: linker-loop thread. Approach code: `packages/ledger/bench/linking/approaches/trail/`. Evaluation tools (gold-aware, outside `approaches/` so the isolation test holds): `bench/linking/trail-dev/`. Every experiment is one row in `trail-dev/iterations.jsonl`.

**95% is not demonstrated, and nothing here is held-out evidence.** Every number is one repeat on dev, in-sample: dev is where the approach was designed, so these are optimistic until a gated test run. Re-scoring stored predictions on corrected gold, dev-informed changes (E6), and the withdrawn v2.0–v2.2 inputs are not held-out progress, and this doc cannot fix that; only a gated run on data not used here can. The runs and reproduce commands below read only dev splits, with `LEDGER_OPEN_CONFIRM` unset. The package-wide test suite run by the pre-commit hook is not covered by that statement: it imports `corpora/synthetic/holdout.test.ts`, which builds the v1 holdout guard data.

Metric: per-event D1 from `arena/event-score.ts`, per stratum with n and a two-sided 95% Wilson interval. The L tiers are scored by `trail-dev/report.ts`, which rejects a run file outright if a row failed, a focal is missing, duplicated or unexpected, `failedCalls` is not a non-negative integer, the file is malformed, or no `completed` spend receipt matches the file's SHA-256. The v2 reporter pinned at `93db9da6` does not apply all of these checks, and no claim is made for it (v2.2 is withdrawn). Rows labelled #1298 (landed) were re-scored on the base at `2623991f`, which includes #1298's dev gold and scorer, with the reproduce command below. "Old gold" means dev gold before #1298 landed; old-gold rows (the L-tier "old gold" rows, the Experiments table and its collapsed history, and E3′'s as-of 74.0) were scored before the base merge and cannot be produced on `2623991f`. The withdrawn v2.0–v2.2 numbers were not re-scored.

Run files and receipts are pinned on `hoplite/linking-trail--results` @ `aa83020f` (this loop) and `b47691a1` (E1–E3). Reproduce a row:

```sh
git fetch origin aa83020fdccb5a8924f1bf338a0df8f00a991aa7
git checkout aa83020fdccb5a8924f1bf338a0df8f00a991aa7 -- packages/ledger/bench/linking/results/arena
cd packages/ledger
bun bench/linking/trail-dev/report.ts L3 bench/linking/results/arena/trail/trail.judged-L3-dev-live-r1-2026-12-05T03-24-25-602Z-96c79099-3e7b-4e43-933b-fc81cf1ec00e.json
# a new $0 run (judged variants need TYPESAFE_API_KEY)
bun bench/linking/arena/run.ts --approach trail --variant cues --tier L1 --split dev --dry
```

## Variants

| Variant | What it does | Status |
|---|---|---|
| `cues` | Deterministic joins and relation rules only, no judge, $0 | Accepted code path |
| `judged` | `cues`, then one Jev listwise pick for chat, sessions and PRs with no firm cue (bar 0.5) | Accepted code path |
| `threaded` | `judged` with thread-root inheritance and a 14-day channel window | **Measured negative by replay** (replay only, in-sample, one repeat): see thread replies below |
| `dev-fit` | `threaded` plus four rules chosen by reading dev misses: ticket judge at bar 0.9, a bare chat `#N` accepted when only one PR has that number, a PR with a structural edge skips the judge, and PR titles in the judge input | **Dev-fitted experiment. Does not count.** The rules are frozen; they need a split not used to choose them, more than one repeat, and an ablation on judgement-only gold before they count |

## L tiers (development only)

Dev only, one repeat, in-sample. Pinned files re-scored on the base at `2623991f` with the reproduce command above. `cues` is the $0 E6 run (receipt `860e42a7`); `judged` is the stored run (`7685311a` code, not re-run: no paid runs).

| Tier | Gold | n | `cues` | `judged` | Receipt charge | p95 (`judged`) |
|---|---|---|---|---|---|---|
| L1 | #1298 (landed) | 93 | 64.5 (54.4–73.5) | **94.6 (88.0–97.7)**: a gold re-score of identical stored predictions, **not a linker gain**; dev only, in-sample, one repeat, n = 93; the lower bound 88.0 is below 0.90 | $0.0014 | 126 ms |
| L1 | old gold | 93 | 57.0 (46.8–66.6) | 79.6 (70.3–86.5): the same predictions on old gold | | |
| L2 | #1298 (landed) | 747 | 24.4 (21.4–27.6), as-of 47.7; deploys 16/22 | 31.1 (27.8–34.5), as-of 48.6; deploys 13/22 | $0.017 | 282 ms |
| L2 | old gold | 747 | 22.2 (19.4–25.3), as-of 45.5 | 29.3 (26.2–32.7), as-of 46.9 | | |
| L3 | #1298 (landed); same scores as old gold | 699 | 65.5 (61.9–69.0) | 85.0 (82.1–87.4) | $0.023 | 151 ms |

- **L1 94.6 is gold, not linker.** The predictions and the `cues` decisions are identical on both golds; the change is entirely in gold (auditor replay: 20 focal gold sets change, 16 outcomes improve and 2 regress). #1298 promotes the four abandoned twins' `implements`, requires the follow-ups' `refs`, and labels SHA-joined deploy links `ships` (a label this loop asked for). Dropping the 8 twin and follow-up focals (`TRAIL_WITHOUT='/pull/510[0-3](3|5)$'`, n 85): `judged` 94.1 (87.0–97.5) on #1298 gold, 87.1 (78.3–92.6) on old gold; `cues` 65.9 (55.3–75.1) and 57.6 (47.0–67.6). n = 93 cannot show 95% per stratum.
- **L2 deploys 13 vs 16:** the stored `judged` run predates E6; `cues` has it. E6 is dev-informed (see release messages).
- **L3 −6.7 against E4's `cues` is the body-mention rule.** 47 PRs whose body says "Implements the change described in VSP-104" without the key in the title. L3 gold says `implements`; v2.2's rule says a bare body mention `refs`. The two benchmarks disagree and the linker follows v2.2's written rule, at a cost of 6.7 points on L3. Not fitted either way.
- **L2 gold has no `child_of` or `contains`.** #1298 added `ships` for SHA-joined deploys only, so every correct `child_of` (185 commits, gold `implements`) and `contains` (79 PRs) still counts as wrong. With structural decisions stripped, analysis only, the `judged` run scored 36.8 on old gold. L2 cannot measure a linker that emits joins until its gold is rebuilt under v2's rules, or retired.

### Which code produced each stored run

Until this head a receipt recorded `git rev-parse HEAD` only, so runs made with uncommitted code carry the previous commit. Receipts now record the commit, whether the ledger package was dirty (run output excluded), and a hash of the uncommitted changes (`arena/code-state.ts`). **Provenance residue, stated plainly.** The `cues` runs called "this head" record a clean tree at `860e42a7`, not the pushed head. Since `860e42a7` nothing the linker reads has changed: `src/` and the non-test code in `approaches/` are identical, and the base merge of `2623991f` changes only gold, the scorer, tests and a type in `corpus.ts`; the auditor's dry reruns at `e47e2a5d` matched every row. Three completed $0 `cues` receipts (L1, L3, L2 at 03:56–03:59, code `d2ec5ebe`, a superseded local commit) have no pinned run file; no number here comes from them. Stored runs whose receipt names the wrong code:

| Runs | Receipt says | Code that ran | What proves it |
|---|---|---|---|
| `cues` L1, L2, L3, 03:17–03:18 | `8425909c` | `7685311a` (uncommitted then) | $0 rerun at a clean `7685311a`: identical decisions on 93/93, 747/747, 699/699 rows. The genuine `8425909c` runs (03:13) differ on 0/93, 67/747, 47/699 |
| `judged` L1, L3, L2, 03:24–03:26 | `8425909c` | `7685311a` (uncommitted then) | Cue half: every row without a judge call matches that rerun (49/49, 508/508, 324/324). **Judge half (44, 239, 375 rows): cannot be proven without spend**, so it rests on the run order and the loader's hash check only |
| E2/E3 `judged`, `cues` 01:14–01:18 | `407f517a` | `407f517a` plus possibly uncommitted changes later committed as `6a83c75a` | Not proven. Superseded; kept only in the experiment log |
| v2.1/v2.2 runs | `58fd1084`, `93db9da6` | this branch's `approaches/trail` copied into those trees | Not proven by the receipt; withdrawn |

### Thread replies (analysis, $0)

Replays of the stored `judged` L3 and L2 runs with the decisions of thread replies replaced. Analysis only: the variants were shaped by reading L3 dev replies, so none counts and none is in a variant.

| Reply rule (replies with no cue only) | L3 D1 (n 699) | L3 gained / lost | L2 D1 (n 747), as-of | L2 lost |
|---|---|---|---|---|
| `judged` as stored | 594 (85.0) | | 219 (29.3), 350 | |
| inherit the root's single link (the frozen `threaded` rule, approximated) | 566 | 15 / 43 | 213, 344 | 6 |
| inherit the thread's latest single link | 568 | 17 / 43 | 213, 344 | 6 |

Blanket inheritance loses: all 43 L3 losses are replies whose gold differs from the root's, and the judge already gets them right from their own text. `threaded` is recorded as measured negative by replay. A further rule, inheriting only when the judge linked nothing, was shaped on L3 replies and is not scored here (dev-fit only, not counted).

**Known dev-gold inconsistency on replies.** Coordinator ruling: a reply carries a topical link when its own text, read with its thread, says or asks something about the target; thread membership alone is not a topical link, and a pure acknowledgement ("thanks", "ok", "will do", a reaction) carries none. Counted mechanically, with no linker rule fitted and no gold relabelled. A reply is a Slack focal whose thread root is another message; a topical thread is one whose root has gold. An acknowledgement is a reply whose text, lowercased, with `:emoji:` codes removed and every character other than letters, digits, `+` and `'` turned into spaces, is non-empty and made only of these words, fixed before counting: `thanks thank you ty thx ok okay kk cool great nice sounds good will do got it no worries np lol haha same noted ack yep yes yeah sure perfect +1`. Gold is read from the dev tier's own links (`arenaTier(tier, "dev")`), not re-attributed as-of.

| Tier | Thread replies | in topical threads | acknowledgements with gold (defect) | non-acknowledgement replies in topical threads with no gold (defect under the ruling) |
|---|---|---|---|---|
| L1 | 2 | 0 | 0 | 0 |
| L2 | 69 | 47 | 0 | 47 (all of them) |
| L3 | 248 | 111 | 3 | 12 (99 carry gold) |

"Non-acknowledgement" is mechanical, so the second defect column is an upper bound: a reply that is not on the list but says nothing about the topic would not be a defect. The classifier is `trail-dev/acknowledgement.ts` (tested), and the 62 row ids are committed in `trail-dev/reply-gold-defects.jsonl`, regenerated with `bun bench/linking/trail-dev/replies.ts bench/linking/trail-dev/reply-gold-defects.jsonl L1 L2 L3` (dev only). **47 vs 44 on L2:** "lgtm" is not on the fixed list, so the three L2 replies "lgtm", "lgtm" and "lgtm :thinking_face:" count as non-acknowledgements. Counting them as acknowledgements gives 44, the auditor's recount; the cause of their figure is inferred, not confirmed. The list stays as fixed before counting, so 47 is the reported number and 44 the reading with "lgtm" added.

### Release messages

The structural join emits `ships` for every PR whose merge SHA equals the deploy's SHA, the same SHA equality #1298's gold uses; it never emits `ships` for a PR a release only lists. Usually exactly one PR owns the SHA. If two PRs were merged with the same SHA, both get `ships`: inherited from `src/links/structural.ts` (`shaJoins`), left for the 4b linker owner, and pinned by a test in `split.test.ts`. Auditor check: no pinned dev row is affected. L2 deploys, re-scored on the landed #1298 gold:

| | deploy D1 (n 22) | L2 D1, as-of |
|---|---|---|
| old gold, runs at `7685311a` and later | 0 | |
| E3-era stored `judged` (`407f517a`): old gold / landed #1298 gold | 16 / 0 | 67.1, 71.9 on landed gold |
| stored `judged` (`7685311a` code) | 13 | 31.1, 48.6 |
| `cues` (`7685311a` code) | 13 | 24.0, 47.3 |
| `cues` (E6, `860e42a7`) | 16 | 24.4, 47.7 |

Of the 16 deploys that list PR ids, 13 flip to correct on #1298 gold with no code change. The other 3 failed because a deploy that ships one PR and names another counted only the other as named, so it emitted `refs`; the written rule is `touches` when a deploy names several PRs. This head counts the shipped PR as named too (E6). The fix was made after seeing those 3 rows on #1298's gold before it landed, so it is **dev-informed** and not a held-out gain; old-gold scores are unchanged on L1–L3. The count is over every item the deploy names, tickets included, so a deploy naming the PR it ships and a ticket `touches` the ticket (tested). That is kept on purpose: `linking.md` makes a source naming several items a shared `touches`, chat counts the same way, and `touches` never merges work items. No dev row exercises the ticket case. Deploys never reach the judge, so `judged` would take the same deploy rows, but it was not re-run. The 6 remaining misses are title-only release notes whose lines the linker matches to tickets while gold names PRs. Mapping a ticket line to its PR stays held until v2.3 has as-of deploy gold.

## Benchmark v2.0–v2.2-dev (withdrawn, debugging fixture only)

The benchmark owner has withdrawn every score on v2.0–v2.2: v2 is a debugging fixture until its as-of membership, deploy-timing and label-provenance fixes pass both auditors at an exact head. **`judged` reads no gold, but it trusts the timestamps and fields the benchmark supplies. v2.2 still uses later PR state and stamps concluded deploys at creation, so no number in this section is a forecast;** evidence waits for v2.3's as-of data.

#1299 @ `93db9da6` (v2.2-dev). 316 gold focals; chat and tickets are synthetic. Same linker before/after, one repeat each:

| Stratum | n | do-nothing floor | `cues` @ 8425909c | `cues` (`7685311a`) | `judged` | `dev-fit` (experiment) |
|---|---|---|---|---|---|---|
| commit | 40 | 65.0 | 97.5 | 100 | 100 | 100 |
| PR ID-bearing | 40 | 5.0 | 60.0 | 90.0 | 87.5 | 90.0 |
| PR ID-free | 40 | 5.0 | 97.5 | 97.5 | 87.5 | 97.5 |
| comment/review | 40 | 0 | 100 | 100 | 100 | 100 |
| deploy | 40 | 0 | 97.5 | 100 | 100 | 100 |
| ticket (synthetic) | 36 | 69.4 | 69.4 | 69.4 | 69.4 | 77.8 |
| chat ID-bearing (synthetic) | 40 | 0 | 57.5 | 57.5 | 87.5 | 92.5 |
| chat ID-free (synthetic) | 40 | 55.0 | 55.0 | 55.0 | 82.5 | 75.0 |
| **overall** | 316 | 24.4 | 79.4 | 83.9 | 89.6 | 91.8 |
| Spend estimated from rows (not a receipt charge) | | | $0 | $0 | $0.011 | $0.009 |

- The `cues` gain on v2.2 comes from v2.2's own label rules, scored on v2.2-dev, which is withdrawn: a PR opened onto another open PR's head branch `refs` it; a ticket key `implements` only from a PR title or after a closing word; deploy and commit text references are `refs`, or `touches` for several; a squash title `… (#N)` `implements` PR N. Agreement with the benchmark's own rules on its own data is not evidence.
- Without the judge, ticket and chat ID-free sit on their do-nothing floors; judgement-only gold is 12/29 judged.

**v2.1-dev** (#1299 @ `58fd1084`): `cues` 79.7% (74.9–83.8) with its reconstructed commit rows, 56.2% (50.7–61.6) without. This reproduced when measured, but it is a sensitivity check only: both sides keep the same retrospective focals and gold. The with/without split was not replayed at this head.

### What the structural join reads

The joins use only fields present on the event at its own time, from the production extractor (`src/links/structural.ts`, `src/links/branches.ts`): a commit push's `data.branch` and `data.sha`; a PR-opened event's `data.headRef` and `data.baseRef`; a PR-merged event's `data.mergeCommitSha`; a deploy's `data.sha`; and a comment's subject path. A commit is `child_of` the one live PR whose head branch matches its push ref, in the same repo, within 7 days. A PR `contains` a commit only through that edge. It never reads a final PR commit list, membership after a force-push, or an edited title or body. Whether the rows it is given are point-in-time is the benchmark's job.

## Spend

One reconciliation, against the $15 thread share (cap $30 total). Receipt charges where a receipt records one; ledger snapshot deltas otherwise.

| Runs | Charge | Basis |
|---|---|---|
| E0 `baseline` L3, L2 live (01:10–01:12) | $0.0466 | receipts ($0.0297 + $0.0169), pinned under `arena/baseline/`. They belong to this loop: same workspace ledger, which reads $0.0466 before the first `trail` run and $0.1298 after the last |
| E2/E3 `judged` L1 ×2, L3, L2 (01:15–01:18) | $0.0421 | receipts ($0.0014 + $0.0001 + $0.0236 + $0.0170) |
| `judged` L1, L3, L2 (03:24–03:26) | $0.0412 | receipts ($0.0014 + $0.0229 + $0.0170) |
| v2.1 scratch tree | $0.038 | snapshot delta; **no pinned live run** |
| v2.2 scratch tree (`judged`, `dev-fit` on V2) | $0.019 | snapshot delta; their receipts record $0 run spend, and the $0.011 / $0.009 above are row sums; **unpinned** |
| **Total** | **$0.187** | of the $15 share. Every other run in this loop was dry ($0). E0's L1 row ($0.0016) is the step-back's earlier run, not charged to this ledger |

An earlier version of this table gave $0.140 and omitted the two baseline runs.

## Design

1. **Cues (free).** The production extractor's proposals (`runsOf`: closing words, branch keys, SHAs, session payloads, URLs, keys) plus exact title lines in deploy or release notes, `Revert`/`Back out`/`Roll back` matched to the earlier PR by weighted Jaccard, and the stacked-PR base join. A bare `#N` in chat is ambiguous (several repos, lockers), so it only pins a candidate for the judge.
2. **Relations.** Structural joins keep the resolver's relation at exact level: a comment is `child_of` its PR, a commit is `child_of` the PR open on its push ref, a PR `contains` those commits, a deploy `ships` every PR whose merge SHA it built (normally one), and a stacked PR `refs` its base PR. Text references: chat `discusses`, or `touches` when it names several items; session `discusses`; a PR `implements` a ticket named in its title or after a closing word and otherwise `refs` it; PR to PR `refs`, or `touches` for a release-note list; a deploy `refs` the one item it names and `touches` each when it names several, counting the PR it ships; a commit `refs`, except a squash title `(#N)`, which `implements` PR N; a ticket `refs`.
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

All rows: one repeat, dev, in-sample, old gold (before #1298) unless marked. Superseded rows (E0–E3′) are in the collapsed history below.

| ID | Change | L1 | L3 | L2 | v2 (withdrawn) | Verdict |
|---|---|---|---|---|---|---|
| E4 | cues + `child_of`, `contains`, `ships` (`8425909c`) | 57.0 | 72.2 | 22.2 | v2.2 79.4 | joins |
| E5 | cues + v2.2's label rules and the stacked-PR join (`7685311a`) | 57.0 | 65.5 | 22.2 | v2.2 83.9 | joins; L3 −6.7 is the body-mention rule |
| E5j | E5 + judge | 79.6 | 85.0 | 29.3 | v2.2 89.6 | current `judged` |
| E5x | `dev-fit` | — | — | — | v2.2 91.8 | experiment, does not count |
| E6 | a deploy counts the PR it ships among the PRs it names (`touches` for several) | 57.0 | 65.5 | 22.2 | — | **dev-informed**, not a held-out gain; L2 deploys 13 → 16 of 22 on the landed #1298 gold |

<details><summary>Superseded experiments (E0–E3′)</summary>

E0–E3 receipts record `407f517a`; the exact code is not provable (see above). All were measured before structural edges.

| ID | Change | L1 | L3 | L2 | Verdict |
|---|---|---|---|---|---|
| E0 | baseline | 68.8 | 43.3 | 18.2 | — |
| E1 | cues only, no judge | 59.1 | 70.5 | — | component |
| E1b | release-note title ties resolve to the PR | 61.3 | 72.2 | — | component |
| E2 | + judged semantic stage | 79.6 | — | — | superseded |
| E3 | chat `#N` pinned not accepted; revert Jaccard | 82.8 | 88.4 | 69.2 | superseded |
| E3′ | E3 re-scored: L1 on the landed #1298 gold; L2 as-of on old gold (74.0) and on landed #1298 gold (67.1 (63.6–70.3), as-of 71.9) | 89.2 (81.3–94.1), landed gold | — | old gold as-of 74.0; landed gold as-of 71.9 | superseded; an earlier 94.6 here was wrong, and `iterations.jsonl` line 12 carries a `WRONG` field saying so |

</details>

## Gold issues sent to the coordinator

1. L1 follow-up PRs: `pr→pr` gold dropped for the regression orgs. Already gold in #1292.
2. L1 regression twins: identical titles, different gold. Adjudicated in #1298.
3. L2: about 165 dev events whose gold target is not visible at the event's time. Ruled: score as-of.
4. L1 deploys: gold `touches`, production `ships` (4 events). #1298 relabels them `ships`.
5. L2 gold has no structural relations, so it scores every correct join as wrong (see L tiers).
6. A ticket key in a PR body: L3 gold says `implements`, v2.2's rule says `refs` (47 L3 PRs, 44 L2 PRs). The linker follows v2.2.
7. Thread replies: L2 and L3 gold disagree with the coordinator's reply ruling (counts above). Not relabelled, not fitted.
