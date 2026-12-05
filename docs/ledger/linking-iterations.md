# Linking iterations (overnight loop, 2026-12-05)

Owner: linker-loop thread. Approach code: `packages/ledger/bench/linking/approaches/trail/`. Evaluation tools (gold-aware, outside `approaches/` so the isolation test holds): `bench/linking/trail-dev/`. Every experiment is one row in `trail-dev/iterations.jsonl`.

Metric: per-event D1 from `arena/event-score.ts` (#1295 @ `19ec3299`), per stratum with n and a two-sided 95% Wilson interval, plus D1 under `goldAsOf` re-attribution. Only dev splits are read. `LEDGER_OPEN_CONFIRM` stays unset. **Every number here is one repeat on dev, in-sample**: dev is where the approach was designed and tuned, so these are optimistic until a gated test run.

The report rejects a run file outright if any row failed, a focal is missing or duplicated, the file is malformed, or no `completed` spend receipt matches the file's SHA-256. Cost is the spend ledger's figure for that run, not summed row charges.

Run files and receipts are pinned on `hoplite/linking-trail--results` @ `b47691a1`. Reproduce a row:

```sh
git fetch origin hoplite/linking-trail--results
git checkout origin/hoplite/linking-trail--results -- packages/ledger/bench/linking/results/arena
cd packages/ledger
bun bench/linking/trail-dev/report.ts L3 bench/linking/results/arena/trail/trail.judged-L3-dev-live-r1-2026-12-05T01-16-51-458Z-357f1a11-9da3-4651-80dd-ded9a046f0ae.json
# a new run (needs TYPESAFE_API_KEY):
bun bench/linking/arena/run.ts --approach trail --variant judged --tier L3 --split dev
```

## Current best

Config `trail/judged` (E3), one repeat each, dev, in-sample. Spend is the ledger figure per run.

| Tier (dev) | n | D1 | 95% CI | Baseline D1 | Spend | p95 latency |
|---|---|---|---|---|---|---|
| L1 | 93 | **82.8** | 73.9–89.1 | 68.8 | $0.0001 | 37 ms |
| L3 | 699 | **88.4** | 85.8–90.6 | 43.3 | $0.024 | 142 ms |
| L2 | 747 | **69.2** | 65.8–72.4 | 18.2 | $0.017 | 273 ms |

Pending gold (both PRs are still with the auditors; not claimed until they merge):

| Tier | Gold | n | D1 | 95% CI |
|---|---|---|---|---|
| L1 | #1298 @ `8477065f` (follow-up refs kept, regression twins adjudicated) | 93 | 94.6 | 88.0–97.7 |
| L2 | `goldAsOf` re-attribution, #1295 @ `19ec3299` | 747 | 74.0 | 70.8–77.0 |

Under `goldAsOf`, L2 commits go to 100% (their gold moves to the later PR) and PRs drop to 0%: a PR now owns the links back to its earlier commits and sessions, which `trail` does not emit yet. The L1 rescore overlays #1298's `truth.ts`, `paired-suite.ts` and `dev-adjudication.ts` on this branch's scorer.

Per stratum (D1 % / n / Wilson lower bound):

| Stratum | L1 | L3 | L2 |
|---|---|---|---|
| commit | — | — | 66.3 / 383 / 61.4 |
| PR ID-bearing | 33.3 / 6 / 9.7 | 95.5 / 154 / 90.9 | 97.9 / 48 / 89.1 |
| PR ID-free | 75.6 / 41 / 60.7 | 0 / 5 / 0 | 94.5 / 55 / 85.1 |
| deploy | 100 / 4 / 51.0 | — | 72.7 / 22 / 51.8 |
| ticket | 100 / 17 / 81.6 | 100 / 147 / 97.5 | 100 / 6 / 61.0 |
| chat ID-bearing | 100 / 4 / 51.0 | 100 / 18 / 82.4 | 51.0 / 49 / 37.5 |
| chat ID-free | 90.5 / 21 / 71.1 | 81.6 / 375 / 77.4 | 66.5 / 158 / 58.8 |
| agent session | — | — | 46.2 / 26 / 28.8 |

Not at target on any tier. The benchmark that decides the claim is v2; these tiers are for development.

## Benchmark v2 (primary, provisional)

v2.1-dev, #1299 @ `58fd1084`: 315 focals. Chat and ticket labels are blind-checked (Sonnet on all, Sol on a 20% sample), the 48 disputed labels are gated until Charlie adjudicates, and the benchmark is still under audit, so every v2 number is provisional. Cues only (E4), no judge, $0, one repeat, in-sample:

| Stratum | n | D1 | 95% CI | Fake-judge baseline |
|---|---|---|---|---|
| commit | 40 | 97.5 | 87.1–99.6 | 80 |
| PR ID-bearing | 40 | 67.5 | 52.0–79.9 | 2.5 |
| PR ID-free | 40 | 92.5 | 80.1–97.4 | 0 |
| comment/review | 40 | 97.5 | 87.1–99.6 | 0 |
| deploy | 40 | 100 | 91.2–100 | 0 |
| ticket | 35 | 74.3 | 57.9–85.8 | 74.3 |
| chat ID-bearing | 40 | 52.5 | 37.5–67.1 | 35 |
| chat ID-free | 40 | 57.5 | 42.2–71.5 | 40 |
| **overall** | 315 | **80.0** | 75.2–84.0 | 28.3 |

The judge has not run on v2 yet. Remaining structural misses are gold questions (below), not missing joins: PR ID-bearing misses are PRs titled with a plan key (`SC-6: …`) that emit `implements` to the same-keyed ticket, and stacked PRs whose `refs` to their base PR is gold in some cases and absent in others.

## Design

1. **Cues (free).** The production extractor's proposals (`runsOf`: closing words, branch keys, SHAs, session payloads, URLs, keys) are mapped to bench relations by source kind. Added: exact title lines in deploy or release notes, and `Revert`/`Back out`/`Roll back` matched to the earlier PR by weighted Jaccard. A bare `#N` in chat is ambiguous (several repos, lockers), so it only pins a candidate for the judge.
2. **Relations by source kind.** Structural joins keep the resolver's relation at exact level: a comment is `child_of` its PR, a PR `contains` the commits whose `child_of` points at it, a deploy `ships` the PR whose merge SHA it built and links nothing else. Otherwise: chat `discusses`, or `touches` when it names several items. Session: `discusses`. Deploy without a SHA match: `touches`. Commit: `implements`. PR: `implements` to a ticket, `refs` to a PR (`touches` for a list). Ticket: `refs`.
3. **Level.** Links from chat and sessions are work-level, so a message about a ticket's work item is right whichever member gold names. GitHub-sourced links stay exact. D1 credits work-level coverage by the gold item and relation (the program's component #6); exact-only is reported beside D1.
4. **Semantic stage** (only when no firm cue exists, for chat, sessions and PRs). The unit is the message plus its thread so far and up to three recent channel roots. Candidates are work items from the as-of view (PR plus ticket cards). A bge-small embedding shortlist keeps 6, with the thread root's cue targets pinned. One Jev listwise call picks one candidate or none, with a plain-text domain document. A pick needs p > p(none) and p ≥ 0.5.

## Research note

Sources fetched and checked 2026-12-05.

- **Retrieve, then rerank; recall bounds accuracy.** BLINK ([arXiv 1911.03814](https://arxiv.org/abs/1911.03814)) retrieves with a bi-encoder and reranks with a cross-encoder. A reranker cannot recover what retrieval missed, so shortlist recall is measured on its own (the `shortlist-miss` bucket).
- **Closed candidate lists and kind constraints.** GENRE ([arXiv 2010.00904](https://arxiv.org/abs/2010.00904)) generates names over an open space; picking from a closed list is safer for us. ReFinED ([arXiv 2207.04108](https://arxiv.org/abs/2207.04108)) uses entity types to shrink candidates: a PR links to tickets, a deploy to PRs.
- **"None" is a first-class answer.** Linking in email and chat needs an explicit NIL decision ([JASIST](https://dl.acm.org/doi/abs/10.5555/3204593.3204603)). The judge always has a `none` option.
- **Domain knowledge in the input.** Ditto ([arXiv 2004.00584](https://arxiv.org/abs/2004.00584)) injects domain knowledge and highlights key spans; Peeters et al. ([arXiv 2310.11244](https://arxiv.org/abs/2310.11244)) find no single best prompt and that demonstrations matter. Hence the domain document, and prompt tuning on dev only. Their work is pairwise; listwise is our extension.
- **Non-textual signals carry thin text.** Hybrid-Linker ([doi](https://doi.org/10.1109/icsme52107.2021.00030)) combines metadata and text classifiers (F 88.9%, +31 over FRLink, +41 over DeepLink). DeepLink ([doi](https://doi.org/10.1016/j.jss.2019.110406)) finds only 42% of issues linked, so precision on no-link events matters.
- **Conversation structure.** Kummerfeld et al. ([P19-1374](https://aclanthology.org/P19-1374/)) use reply structure, time gap and same author; Chatterjee et al. ([doi](https://doi.org/10.1145/3379597.3387493)) disentangle Slack. The thread is context, not the source text.
- **Hybrid retrieval.** Anthropic Contextual Retrieval ([post](https://www.anthropic.com/news/contextual-retrieval)): failures 5.7% → 2.9% with contextual BM25, 1.9% with reranking. Cursor ([post](https://cursor.com/blog/semsearch)): semantic plus grep beat grep alone.
- **Keep it simple and single-call.** Anthropic, Building effective agents ([post](https://www.anthropic.com/engineering/building-effective-agents)); Cognition, Don't build multi-agents ([post](https://cognition.com/blog/dont-build-multi-agents)): one judge sees the whole candidate set.
- **Evaluate by error analysis, fit thresholds on held-out data.** Hamel Husain ([FAQ](https://hamel.dev/blog/posts/evals-faq/)), OpenAI ([guide](https://developers.openai.com/api/docs/guides/evaluation-best-practices)), conformal risk control ([arXiv 2208.02814](https://arxiv.org/abs/2208.02814)).

## Experiments

Error buckets for wrong events: `fp-nolink` (gold empty, something emitted), `invisible-gold` (a gold target is not visible at the event's time), `shortlist-miss`, `abstained` (gold target shortlisted, nothing emitted), `wrong-item`, `wrong-relation`, `wrong-sibling`, `partial-miss`.

All rows: one repeat, dev, in-sample, base gold unless marked.

| ID | Change | Hypothesis | L1 D1 | L3 D1 | L2 D1 | Verdict |
|---|---|---|---|---|---|---|
| E0 | baseline | reference | 68.8 | 43.3 | 18.2 | — |
| E1 | cues only, no judge (at `6a83c75a`) | structure fixes ID-bearing strata for free | 59.1 | 70.5 | — | component (L3 PR-ID 0 → 95.5 at $0) |
| E1b | cues only, current code: a release-note title line that matches both a PR and its same-titled ticket now resolves to the PR | title ties were silently dropping every bundle line | 61.3 | 72.2 | — | component (L3 PR-ID 95.5 → 100, PR ID-free 0 → 100, at $0) |
| E2 | + judged semantic stage | listwise over work items fixes ID-free chat | 79.6 | — | — | best (L1 chat ID-free 38 → 90.5) |
| E3 | chat `#N` pinned not accepted; revert Jaccard | bare numbers are ambiguous | **82.8** | **88.4** | **69.2** | best |
| E3′ | rescore of E3 on pending gold (#1298 for L1, `goldAsOf` for L2) | — | 94.6 | — | 74.0 | pending gold |
| E4 | cues only + structural relations (`child_of`, `contains`, `ships`), deploy links only what it ships | structure closes v2's zero strata at $0 | 57.0 | 72.2 | — | best on v2 (80.0, provisional); L1 −4.3 is the deploy `touches`/`ships` gold conflict |

The E1b title fix is in the code but has not yet been measured with the judge; the next judged run (E5) includes it, so E5's delta over E3 mixes both changes on PR strata. E3 also ran with a domain document that quoted dev-scenario phrases; after the audit it is generic, and E5 measures that change too.

### E3 error analysis

- **L1 (16 wrong).** `fp-nolink` 10: four are follow-up PRs ("Follow-up to <URL>") whose `refs` gold is dropped by `paired-suite.ts` in the regression orgs, and three are twin regression PRs with identical titles and different gold. Both are gold issues, sent to the coordinator, not fitted. `abstained` 5: four regression PRs whose titles don't name the ticket's symptom ("Instrument checkout authorization failures" → "Preserve cart after a declined payment"), and "Can someone take the one I was just talking about?" (underspecified). `invisible-gold` 1 (`pull/48`).
- **L3 (81 wrong).** `abstained` 29 and `fp-nolink` 17 are mostly thread replies: some short acknowledgements are gold-linked ("ok cool, thanks"), others are not ("thanks, I'll watch the dashboards"). `wrong-item` 15 and `shortlist-miss` 15: ID-free release messages that list several items ("going out tonight: a; b; c") get one link, not three.
- **L2 (230 wrong).** `invisible-gold` 165: commits pushed and sessions finished before their PR existed, standups naming tickets created later. This is not an impossibility bound: of 183 dev events whose gold names a not-yet-visible target, 18 (12 sessions, 6 chat) still score D1 through a visible sibling at work level. The coordinator's ruling is to score as-of (`goldAsOf`); see the pending-gold table. `fp-nolink` 34.

## Gold issues sent to the coordinator

1. L1 follow-up PRs: `pr→pr` gold is dropped for the regression orgs, so a correct `refs` to the primary PR scores wrong (4 events). Already gold in #1292.
2. L1 regression twins (`51003`/`51004` and the same pattern in each regression org): identical titles, different gold. Adjudicated in #1298.
3. L2: about 165 dev events whose gold target is not visible at the event's time. Ruled: score as-of; `goldAsOf` in #1295 @ `19ec3299`.
4. L1 deploys: gold is `touches` to the PR; v2 and the production resolver use `ships`. The linker emits `ships` (4 events).
5. v2 PRs titled with a plan key (`SC-6: …`) opened after the same-keyed ticket: gold has no `implements` and credits the ticket to a different PR with the same key. Not fitted.
6. v2 stacked PRs: `refs` to the base PR is gold for some (`pull/12` → `pull/11`) and absent for others with the same shape (`pull/3`, base `feat/gmail-sync-mail-1`). Not fitted.
