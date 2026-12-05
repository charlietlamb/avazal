# Linking step-back: what is going wrong

Status: provisional. Dev data only (L1/dev, 93 focals, and spike 1's 150-focal synthetic context set). No run, score or analysis here read the confirm split, holdout or L4; the package test suite is the one qualification, set out under "Checks". Scoring base: arena `d230ee69` on `hoplite/ledger-linking` (#1275, both auditors passed); rescored unchanged after merging `f91e419e` (#1277). After merging `2623991f` (#1292 and #1298, the adjudicated dev gold) every adjudicated number below was regenerated on that gold: 93 focals, 53 exact links (`linking-dev-gold.md`, Round 3). Numbers marked **fixture gold** are on the 48-link fixture gold and were not regenerated. Branch: `hoplite/linking-step-back`.

## Summary

1. **The 8%–74% spread (fixture gold) is not a scorer bug.** Rescored live on one scorer, one 93-focal set and one failure rule (36 L1 runs, 0 failed rows, 0 failed judge calls), the arms still range from 8% to 74% exact recall on the fixture gold (48 links; 11% to 65% on the 53-link adjudicated gold). They differ in what they let the judge see: context arms use a strict lexical shortlist and judge the lone message (8–13% recall, fixture gold), dense@5 hands the judge everything (72% recall at 40% precision, fixture gold), and the baseline sits between. Two old numbers were not comparable: the judge spike's P .86 / R .25 applied a 0.70 bar, and the old caches could not be replayed (absent, and the spike runners no longer typecheck against the merged arena), so every arm was rerun live.
2. **About a third of the baseline's errors on the fixture gold are the dev gold, not the linker.** Of ~33 errors per baseline run against the fixture gold (48 links), 11 are ambiguous or wrong gold (a ticket and its PR both correct but only one labelled, companion PRs labelled as implementing the ticket, follow-up `refs` edges the suite drops), 2 are gold PRs that are not visible at the as-of time, and 2 are messages a careful human could not link ("Ship that one if everyone agrees"). On the adjudicated dev gold now on the base (#1292 and Round 3 in #1298; 53 links) the baseline scores 69/61 exact and 88/73 work P/R, against 65/67 and 70/70 on the fixture gold. Exact recall falls because the gold grows from 48 to 53 links while the baseline still hits 32–33 of them per run: in no repeat does it emit the four follow-ups' `refs`, the four deploys' `ships` (relabelled from `touches`) or the two links re-attributed onto their PRs. These are label corrections on the same stored decisions, not a linker change. Two earlier versions of this number are gone. 86/69 forgave any pick of an acceptable target whatever its relation, and counted a pick of the closed, abandoned PR as its primary; both auditors rejected it. 76/69 was on the Round 1 gold (47 links), which Rounds 2 and 3 replaced.
3. **The real linker defects are three, and none is the model size.**
   - *Unit of decision.* The baseline judges the whole Slack thread (`org-index.ts` concatenates the messages; `candidates.ts` uses that as the source) but is scored per message. On the synthetic context set it links every reply in a thread to the thread's PR: 30/30 continuations right, but 15/15 off-topic replies ("The kettle in the break room is back") and 15/15 explicit topic switches wrong. The context spike fixed switches (18–20 of 45) but lost every continuation, because it judged the message alone.
   - *Deterministic links missing from the shortlist.* `Refs https://…/pull/127`, `Duplicate of FORM-33` and a revert are never candidates for the baseline (on the fixture gold, 4 of its 7 "not retrieved" misses are ID-bearing). On the adjudicated gold (12 ID-bearing links) structure-full-exact and structure-flat already get ID-bearing links at 100% and 97% recall; structure-always-review gets 81%.
   - *Wrong targets pass the judge.* "The calendar team lunch moved; don't set a reminder for the old slot" is linked to the reminder PR and ticket. Pairwise Nouls let 16–18 wrong targets through per run, a listwise "pick one or none" judge 6–8, the baseline 6–7 (fixture gold, counted by `stepback/buckets.ts`; `linking-program.md` quotes 11–13 → 3 for pairwise → listwise from the difficulties audit's classifier, a different bucket rule, so the two pairs are not comparable). In every arm 4 of them are follow-up PRs ("Follow-up to <primary URL>") claimed as an exact link to the ticket instead of a `refs` to the PR they name.
4. **95% precision and recall on everything is not reachable on what a message shows**, and it cannot be demonstrated on this dev set at all. ID-bearing and structural links look reachable. ID-free work-level links reach 93% precision at 71% recall (listwise, adjudicated gold). ID-free exact targets cap well below 95/95: even when the judge is *handed the correct work item*, it picks the right PR among siblings only 73% of the time (oracle, fixture gold). To show 95% with 95% confidence needs ≥59 links per class with zero errors, ~181 if the true rate is 98%, and ~361 at 97%; L1/dev has 12 ID-bearing gold links (8 on the fixture gold).

## 1. One scoreboard

Every arm is in `packages/ledger/bench/linking/approaches/stepback`, run as `bun run arena --approach stepback --variant <arm> --tier L1 --split dev --repeat 1..3`, scored by `arena/score.ts`. Work for arms that emit only exact links is `workFromExact` (the work item of each exact pick). Fixture gold: 48 exact links (40 ID-free, 8 ID-bearing) and 44 work items. Adjudicated gold: 53 exact links (41 ID-free, 12 ID-bearing) and a summed per-focal work gold of 53. The labels are `corpora/synthetic/dev-adjudication.ts`, built into the dev world by `paired-suite.ts` and `truth.ts` and scored by `arena/score.ts`. This branch carries the base's copies of those files unchanged (`2623991f`), so the adjudicated gold has one path and its edges are never added twice; `linking-dev-gold.md` is its record. The fixture-gold columns are the pre-#1292 world and were not regenerated here: reproduce them with `analyze.ts` at `b06a214d`. In the adjudicated gold the companions' `implements` edges are dropped and the companions keep their work item as work-only gold, the follow-up `refs` edges are kept, the SIGN-28 relay message gets `discusses SIGN-28`, the two links whose PR opens after the message move onto the PR as `refs` back to the message, each abandoned twin `implements` the ticket at its own opening, and a deploy `ships` the PR whose merge SHA it carries. An acceptable alternate is not counted as a pick: at exact level only with its allowed relation, at work level by target (alternates v2). From any focal after its closure, a pick of the abandoned PR is an error. `bun run arena:rescore <dir>` on the 36 stored runs gives the same adjudicated exact and work numbers as this table, and they equal the Round 3 columns of `linking-dev-gold.md`.

Mean of three live repeats, P/R in %. The first five columns are fixture gold (48 links, not regenerated); the `Adj.` columns are the adjudicated gold (53 links), regenerated at this head:

| Arm | Exact | Work | ID-free exact | ID-free work | ID-bearing exact | Adj. exact | Adj. work | Adj. ID-free exact | Adj. ID-free work | Adj. ID-bearing exact | Failed rows/calls |
|---|---|---|---|---|---|---|---|---|---|---|---|
| baseline (semantic+manifest+judgeall) | 65/67 | 70/70 | 66/68 | 71/71 | 63/63 | 69/61 | 88/73 | 71/67 | 85/75 | 63/42 | 0/0 |
| listwise (new: pick one or none) | 65/58 | 70/59 | 70/65 | 77/67 | 36/25 | 70/53 | 94/65 | 76/63 | 93/71 | 36/17 | 0/0 |
| listwise + companion Noul, 0.7 bar | 73/15 | 90/20 | 69/15 | 88/21 | 100/13 | 74/11 | 100/18 | 70/11 | 100/21 | 100/8 | 0/0 |
| judge-pairwise (workJudge+exactJudge) | 59/74 | 67/74 | 62/77 | 72/85 | 45/63 | 59/64 | 85/79 | 63/71 | 84/87 | 45/42 | 0/0 |
| retrieval-dense@5 | 40/72 | 51/81 | 41/73 | 47/77 | 34/63 | 42/65 | 63/82 | 44/72 | 56/80 | 34/42 | 0/0 |
| structure-full-exact | 56/62 | 56/75 | 52/54 | 53/69 | 67/100 | 70/62 | 75/77 | 59/51 | 67/71 | 100/100 | 0/0 |
| structure-flat | 59/58 | 65/70 | 56/51 | 65/65 | 66/96 | 74/58 | 89/74 | 64/47 | 85/67 | 100/97 | 0/0 |
| structure-always-review | 63/55 | 57/77 | 64/52 | 54/72 | 59/71 | 80/57 | 75/79 | 73/50 | 68/73 | 100/81 | 0/0 |
| agentic-static | 47/46 | 79/43 | 59/50 | 81/47 | 15/25 | 62/47 | 99/43 | 70/46 | 98/48 | 46/50 | 0/0 |
| agentic-cascade | 48/47 | 79/42 | 60/51 | 81/46 | 15/25 | 64/49 | 99/42 | 73/49 | 98/47 | 46/50 | 0/0 |
| context-work-card | 52/13 | 38/7 | 92/9 | 33/6 | 31/29 | 85/18 | 100/8 | 85/8 | 100/5 | 86/53 | 0/0 |
| context-plain | 46/8 | 45/8 | 100/4 | 37/6 | 32/25 | 96/14 | 100/6 | 100/4 | 100/6 | 95/50 | 0/0 |

Adjudicated numbers are the mean of the three per-run ratios, rounded once (context-plain exact recall per run: 15.1, 13.2, 15.1). The arena scorer does not count an acceptable alternate as a pick, so its baseline exact precision is 32/47, 33/47 and 32/46 per run; `linking-program.md` A2 quotes the same first run as 32/50, counting all 50 exact picks, and the same recall, 32/53.

Repeat spread is small. Fixture gold: baseline exact 64–66 / 67–69, listwise 63–67 / 56–60, pairwise 57–60 / 73–75, dense@5 39–41 / 71–73. Adjudicated gold: baseline 68–70 / 60–62, listwise 68–73 / 51–55, pairwise 59–60 / 64, dense@5 41–43 / 64–66.

**Every discrepancy against the spike reports** (the rerun column is fixture gold, 48 links, as the spikes were):

| Spike number | Rerun | Why they differ |
|---|---|---|
| Baseline 65–67 / 65–69 | 65/67 | Same. |
| Dense@5 recall 69–73, P ~39 | 40/72 | Same. Candidate set: the judge sees 5 dense neighbours per kind, and its pairwise yes/no lets siblings and decoys through. |
| Structure full-exact 58/64, work 56/75 | 56/62, 56/75 | Same within repeat noise. |
| Judge alone P .86 R .25 | 59/74 | **Decision policy.** The spike applied a 0.70 confidence bar; the arena scores the approach's own picks. On the rerun's curve, thresholding near 0.7 gives a similar high-precision, low-recall point. |
| Agentic static 45/47 | 47/46 | Same. |
| Context plain 6.9% recall | 8% | Same. **Candidate set and unit**: a strict lexical shortlist plus judging the lone message. Its precision is 96% on the adjudicated gold. |
| Context synthetic 100% P at 40% R | 100% P, 26–27% exact R, 30% work R | Same arm, different spike scorer (per-family hits). |

The denominator is the same in every row (93 focals; 48 exact, 44 work on the fixture gold), abstentions count as no pick, and a row with any failed judge call is failed and excluded (arena head after `4415e448`). No row failed in any run.

## 2. Error analysis (L1/dev)

Each exact miss and false positive was classified by `stepback/errors.ts` and `stepback/buckets.ts`, with the subjective buckets (d, e) taken from the dev adjudication. A false positive is (d) only when the corrected gold accepts that exact target with that relation. Counts per run, three repeats, against the fixture gold (48 links), classified at `b06a214d` with the Round 1 adjudication. This table and the examples under it are **fixture gold** and were not regenerated: the (d) and (e) labels are judgements about those errors. At this head the same two scripts read the 53-link gold and count 39, 37 and 38 baseline errors per run; those errors have not been classified by hand, so no bucket table is given for them.

| Bucket | Baseline | Listwise | Pairwise judge |
|---|---|---|---|
| (a) target not retrieved (miss) | 7, 7, 7 | 7, 7, 7 | 7, 7, 7 |
| (b) judge said no or low (miss) | 1, 1, 2 | 5, 7, 5 | 0 |
| (b) judge said yes to a wrong target (FP) | 7, 6, 6 | 7, 8, 6 | 16, 18, 16 |
| (c) decision policy or threshold (miss) | 1, 0, 0 | 1, 0, 0 | 0 |
| (c) policy kept a judge-less pick (FP) | 3, 3, 3 | 0 | 0 |
| (d) gold ambiguous, wrong or several valid (miss) | 3, 3, 3 | 3, 3, 3 | 1, 2, 1 |
| (d) gold ambiguous, wrong or several valid (FP) | 8, 8, 8 | 8, 8, 8 | 8, 8, 8 |
| (e) focal plus as-of view lacks the information (miss) | 2, 2, 2 | 2, 2, 2 | 2, 2, 2 |
| (f) scorer or fixture artifact (miss) | 2, 2, 2 | 2, 2, 2 | 2, 2, 2 |
| Total | 34, 32, 33 | 35, 37, 33 | 36, 39, 36 |

Work-level errors are mostly the same events: most (b) false positives and every (d) case below are inside the gold work item.

**Examples** (baseline repeat 1 unless noted; `free` = ID-free):

- (a) not retrieved
  - `pull/130` "Refs https://github.com/scenario-7100/courier/pull/127" → `pull/127` (ID-bearing URL; not a candidate)
  - `linear:FORM-36` "Duplicate of FORM-33: same form reset after validation." → `FORM-33` (ID-bearing)
  - `linear:FORM-40` "FORM-33 fixed the reset; this follow-up explains…" → `FORM-33` (ID-bearing)
  - `pull/212` "Back out parallel PDF previews…" → `pull/207` "Enable parallel PDF previews" (revert)
  - `pull/705` "Offer country-specific postal examples" → `linear:FORM-40` "Add inline postal-code guidance"
  - Slack "Down in the loading bay the reader loses signal for a bit." → `pull/51024` "Replay queued warehouse scans in arrival order"
  - Slack "The address stays now. Can the helper show what a valid postcode looks like?" → `pull/705`
- (b) judge
  - FP: "The calendar team lunch moved; don't set a reminder for the old slot." → `pull/51014` and `CALENDAR-51011` (reminder invalidation). Same in all three arms.
  - FP, every arm: follow-up PRs `pull/51005`, `51015`, `51025`, `51035` ("Follow-up to <primary URL>") → their ticket as an exact link. The ticket is in the right work item, so these are work hits, but the exact link the body names is `refs` to the primary PR.
  - FP: "The address stays now. Can the helper show what a valid postcode looks like?" → `FORM-33`, the separate, earlier fix.
  - FP (baseline r1 only): "Moving the appointment leaves a reminder at the old time." → `pull/51013`, the abandoned PR with the primary's title, already closed unmerged at the as-of time.
  - FP (pairwise): "Could the warehouse crew move the handheld charging station?" → `pull/51021` "Replay queued warehouse scans after shift handoff"
  - FP (pairwise): "Do the captions for the launch reel need a second proofread?" → `CAPTIONS-51031` "Prevent subtitle drift after seeking backwards"
  - FP (pairwise, ID-bearing): "Billing is live. Shipped: …/pull/302 …" → `pull/306` (a PR the deploy note does not list)
  - Miss: "Down in the loading bay the reader loses signal…" → `WAREHOUSE-51021` "Keep scan order when the handheld reconnects" (retrieved, scored low)
- (c) policy (baseline keeps feature-only picks the judge never saw)
  - "For the incident drill, hand out the empty shard map printout." → `pull/407` "Roll back the empty shard map"
  - "Status panel update: the crane operator swapped lunch shifts." → `pull/62` "Throttle crane status updates in the operator panel"
  - "Could the warehouse crew move the handheld charging station?" → `pull/51021`
- (d) gold ambiguous, wrong or several valid
  - "Please make a refresh harmless; counting the repeated voucher charges won't prevent them." → `linear:CART-79` "Stop reapplying vouchers on page reload": the message describes the ticket's problem; gold labels only the PR.
  - "The shard map is empty. Restore the previous shard assignments…" → `SEARCH-401` "Incident: every query returns an empty page": the incident ticket and the rollback PR are both right.
  - "Picking up the invitation cutover… keep accepting the previous signature until pending links…" → `SIGN-28` "Rotate invite secret without breaking pending links": restates the ticket, and becomes this message's gold in place of the unreachable PR.
  - Companion PRs `pull/51002` "Instrument checkout authorization failures", `pull/51012` "Expose reminder delivery metrics…", `pull/51022` "Show replay progress…" are gold `implements` of the ticket; they support the work but do not implement it.
  - On the fixture gold, `paired-suite.ts` dropped every `pr→pr` gold edge in the regression orgs, including follow-up PRs whose body says "Follow-up to <primary URL>". The adjudicated dev gold keeps the follow-ups' `refs` edges.
- (e) insufficient evidence
  - "I've heard enough. Ship that one if everyone agrees." → `pull/310` (`prior-channel-root`)
  - "Can someone take the one I was just talking about?" → `pull/64` (`prior-author-posts`)
- (f) artifact
  - "It should paint from disk before trying the network." → `pull/48`: gold PR not in the as-of view.
  - "Picking up the invitation cutover…" → `pull/95`: gold PR not in the as-of view.
  - In the adjudicated gold both links sit on the PR, pointing back at the message with `refs`.

**Careful-human ceiling (estimate, not a second annotation).** On the fixture gold, a careful human reading only the message and the as-of view loses the 2 (e) and 2 (f) links and would not call the 4 companion PRs implementations, so exact recall caps at about 40 of 48 (83%). On the adjudicated gold (53 links) only the 2 (e) links are lost, so the ceiling is about 51 of 53 (96%) exact recall. The (e) cases are unreachable at any model strength: the right move is to ask the person or abstain.

## 3. Ceiling and upgrade experiments

All live, paired against the baseline on the same focals, three repeats each, 0 failed rows and 0 failed calls in every run.

**(i) Listwise vs pairwise.** "Pick exactly one candidate or none" over full cards (title, body to 1,500 characters, author, participants, opened, merged and closed times) per kind. On fixture gold it matches the baseline's precision (65) at lower recall (58 vs 67). On adjudicated gold (53 links) it has the best work precision of the arms that keep recall (94/65 work against the baseline's 88/73; 93/71 against 85/75 ID-free), and its exact picks are level with the baseline's on precision at lower recall (70/53 against 69/61). Its judge-yes false positives drop from 16–18 (pairwise) to 6–8 (fixture gold). It loses recall because "none" wins on short continuations. The TypeSafe companion-Noul pattern (Choice without "none", plus a separate "any candidate fits" Noul, both ≥ 0.7) is very conservative: on adjudicated gold 74/11 exact and 100/18 work. A first run of it scored zero picks because of a bug in this branch (a Noul answer is keyed by its question name, not `name/criterion`); after the fix the same cached calls were rescored at $0.
On the synthetic set (150 focals, all with conversation; 90 exact and 105 work gold), means of three repeats:

| Arm | Exact P/R | Work P/R | Continuations (30) | Switches (45) | Off-topic picked (15) |
|---|---|---|---|---|---|
| baseline | 36/52 | 47/59 | 30 | 5–6 | 15 |
| listwise | 40/51 | 50/55 | 30 | 2–4 | 15 |
| listwise + companion | 69/9 | 69/7 | 6–9 | 0 | 3–4 |
| context-plain | 100/26 | 100/29 | 0 | 18–20 (exact) | 0 |

**(ii) Stronger model.** Not available. The arena already calls `jev-1.14.0`, the newest model in the TypeSafe docs; production `JEV_MODEL` defaults to `jev-1.13.0` (`src/links/jev-judge.ts`). System One exposes no reasoning, temperature or seed controls, and no System Two or reasoning endpoint is documented. The plan's stage 5 cascade needs a different provider and its own disclosure, so it was not run. Evidence against model size being the main limiter: the oracle below.

**(iii) Oracle context.** Listwise judge given the gold work item's visible member cards (an upper bound on what context buys): exact 73/69 (ID-free 78/80), work 100/80, identical across three repeats. These are **fixture gold** (48 links) and cannot be regenerated without Jev: the oracle's cards were built from the fixture gold's work items. Knowing the work item makes work links perfect but leaves exact choice among siblings at 73% precision. On the synthetic set the conversation is the context, and it cuts both ways (above).

**(iv) Precision–coverage.** Best in-sample coverage (recall) at precision ≥ 95%, thresholding each arm's own confidence, fixture gold (48 links, not regenerated) · adjudicated gold (53 links, regenerated):

| Arm | Exact | Work | ID-free exact | ID-free work | ID-bearing exact | ID-bearing work |
|---|---|---|---|---|---|---|
| baseline | 4 · 4 | 5 · 4 | 5 · 5 | 6 · 5 | 63 · 42 | 63 · 67 |
| listwise | 12 · 6 | 17 · 59 | 12 · 7 | 19 · 67 | 13 · 8 | 13 · 47 |
| judge-pairwise | 8 · 14 | 2 · 69 | 3 · 8 | 3 · 72 | 50 · 33 | 31 · 50 |
| structure-full-exact | 0 · 0 | 0 · 0 | 0 · 0 | 0 · 0 | 0 · 100 | 0 · 100 |
| agentic-cascade | 2 · 1 | 7 · 42 | 7 · 19 | 27 · 47 | 13 · 3 | 13 · 25 |

The 97% and 99% columns equal the 95% column or are lower (see the curves page). These points are in-sample: the threshold is picked on the data it is scored on. With a one-sided 95% Clopper–Pearson lower bound on precision instead, **every arm's coverage is 0 at all three targets**: no operating point has enough picks. Only one claim is defensible: on the adjudicated gold the listwise and pairwise judges' confidence ranks **work-level** picks well enough to reach 59% and 69% coverage at ≥ 95% in-sample precision (67% and 72% ID-free). Exact picks do not rank that well: 6% and 14% (7% and 8% ID-free). The work-level ranking is the thing to calibrate on a held-out set.

## 4. Research audit

What `linking-research.md` recommended and the spikes did not implement or test faithfully:

1. **Error analysis first.** None of the five spikes classified errors before tuning, so the gold problems (a third of baseline errors on the fixture gold) went unseen ([Hamel Husain, evals FAQ](https://hamel.dev/blog/posts/evals-faq/why-is-error-analysis-so-important-in-llm-evals-and-how-is-performed.html); [OpenAI evaluation best practices](https://developers.openai.com/api/docs/guides/evaluation-best-practices): validate the grader against human labels before optimizing).
2. **"Link the conversation, not the lone message" (§1).** The research makes the conversation the *context* and asks a `same-conversation` Noul per message so a reply that changes subject gets its own links. The baseline instead makes the conversation the *source*, so every reply inherits; the context spike judged the message without the conversation. Neither built the design, and the synthetic set shows each failure mode at 15/15. Cognition's point is about passing decisions forward, not merging inputs ([Don't build multi-agents](https://cognition.com/blog/dont-build-multi-agents)).
3. **Generic judge (§4): Noul rows, companion Noul and a relation Choice in shuffled order.** The spikes used one or two Nouls per pair. The companion Noul was first tested here ([companion Noul](https://docs.typesafe.ai/patterns/companion-noul), [Noul](https://docs.typesafe.ai/primitives/noul)). Shuffled order and the per-row Nouls are still untested.
4. **Selection rather than pairwise matching.** Wang et al. find that *selecting* among candidates beats independent pairwise matching for LLM entity matching ([Match, Compare, or Select?](https://arxiv.org/abs/2405.16884)). No spike did this before the listwise arm here. It improves precision; recall needs the "none" bias fixed.
5. **Calibration (§7).** "Confidence is not correctness until it is calibrated on labels" ([TypeSafe confidence](https://docs.typesafe.ai/confidence)). No spike fitted Platt on one set and scored on another; every bar was chosen on dev.
6. **Strong model only for the middle band (§5).** Untested: no reasoning model is available through Jev, and the agentic spike reused Jev System One ([SDE cascade](https://docs.typesafe.ai/cookbooks/sde_cascade)). Peeters et al. found that strong general models match well zero-shot and smaller ones need demonstrations or fine-tuning ([Entity matching using LLMs](https://arxiv.org/abs/2310.11244)), so a few confirmed links as examples is a cheaper test than a new model.
7. **Cards (§2) and contextual summaries (2a).** Work-item cards with member PR titles, file paths and people, and model-written summaries, were not tested. Anthropic reports contextual retrieval cut top-20 retrieval failures from 5.7% to 2.9% ([contextual retrieval](https://www.anthropic.com/news/contextual-retrieval)). Retrieval is not the main gap here (dense@5 covers 46/48 on the fixture gold), so this is lower priority.
8. **Seven signals fused to top 5 (§3).** `usual`, `people` and `recent` need trusted history; L1 has none (0 focals), so they cannot be measured on L1. Bounded parallel lookups ([SWE-grep](https://cognition.com/blog/swe-grep)) were tried by the agentic spike without a stronger model.
9. **Bounds per class (§ measures).** The research asks for one-sided Clopper–Pearson bounds per scenario. The spikes report point estimates; at L1's size those bounds are far below 0.95 (§3 iv).
10. **Entity alignment's review band.** TypeSafe's closest analogue routes a middle band to curators, and even its merge recommendations disagreed with the reference 16% of the time ([entity alignment](https://docs.typesafe.ai/cookbooks/entity_alignment)). Suggest-and-review is normal for this task; 95% auto-accept on ID-free exact links has no published precedent.

## 5. Distance to 95% and recommendation

Charlie's target: 95% precision **and** recall per class, on failure-free rows. Best arm per class, adjudicated gold (fixture gold in brackets):

| Class | Best arm | P/R now | Distance to 95/95 | What closes it | Realistic ceiling from the message |
|---|---|---|---|---|---|
| Deterministic and structural (ID, URL, branch, manifest, thread reply) | structure-full-exact | 100/100 on 12 links [67/100] | At target on tiny n; unproven | Add `Refs <URL>`, `Duplicate of KEY` and revert edges to the shortlist as structural candidates (4 of the baseline's 7 retrieval misses on the fixture gold); keep the follow-ups' `pr→pr` `refs` edges in the gold, as the adjudicated dev gold now does | 99/≥95 |
| ID-bearing semantic | structure-flat / always-review | 100/81–97 [59–66/71–96] | 0 P / up to −14 R | Same as above, plus a listwise pick when a message cites several PRs (the billing deploy) | 95/90–95 |
| ID-free work | listwise 93/71; pairwise 84/87; baseline 85/75 | −2 P / −24 R (listwise) | Message-level unit with the conversation as context and a same-conversation question; union dense@5 into the shortlist; judge the work item first | 90–95 / 75–85 |
| ID-free exact | listwise 76/63; baseline 71/67 [66/68] | −19 to −24 P / −28 to −32 R | Link the work item first and the exact PR second; take a follow-up's `refs` from its URL instead of judging it against the ticket; the remaining sibling choice is the hard part (oracle: 73% even with the work item known, fixture gold) | 85–90 / 65–75 (estimate); in-sample 95% precision only at 5–8% ID-free exact coverage for the baseline, listwise and pairwise arms and 19% for agentic-cascade today (adjudicated gold, §3 iv), with the rest as suggestions |
| With conversation (synthetic) | context-plain 100/26 exact; baseline 36/52 | −59 P (baseline) or −69 R (context) | The §1 design: message as source, thread as context, a per-message continue-or-switch question | Not measurable on L1 (3 focals with conversation) |

Per error bucket: (a) not retrieved closes with structural refs and the dense@5 union; (b) judge errors close with listwise selection (FPs 16–18 → 6–8, fixture gold), structural `refs` for follow-ups (4 of the rest, also fixture gold) and, untested, a stronger model or examples; (c) policy errors close by requiring a judge verdict for ID-free picks; (d) gold errors close with the adjudicated dev gold (#1292 and #1298, merged); (e) only closes by asking the person; (f) is a fixture fix.

**Architecture with the best precision at measurable coverage:** see §6.

**Ship tonight (suggestions only, auto-accept off):** deterministic and structural links as today, and the baseline arm's ID-free picks as *work-item* suggestions, not exact-PR claims. Do not ship the context arms (14–18% exact recall on the adjudicated gold; 8–13% on the fixture gold) or dense@5 alone (42% exact precision adjudicated; 40% fixture).

**Later:** build the message-unit and same-conversation design; listwise work-first selection with a fixed "none" bias; fit Platt on dev and score on a held-out set; test a stronger reasoning model for the middle band once one has a disclosure.

**Held-out sample size:** see §7.

## 6. Design: recommended linker

This is a bench design for the linker build (thr_337882f0433a49579c4a5d131bb440a3, B-P4b) to implement against. It changes no production code and no plan section. Each step names the evidence for it.

1. **Structural first.** Owner-recorded and system keys decide alone: ticket key or PR URL in a title, body or branch, `Fixes`/`Refs <URL>`, `Duplicate of KEY`, a revert's `This reverts`, deploy manifests, merge and deploy SHAs, and the Slack thread key. These are written as candidates *and* links before any model runs. Evidence: on adjudicated ID-bearing links structure-full-exact reaches 100/100 and structure-flat 100/97; structure-always-review reaches 100/81. 4 of the baseline's 7 retrieval misses (fixture gold) are `Refs <URL>`, `Duplicate of KEY`, follow-up and revert edges that never reached its shortlist.
2. **One decision per message, with the thread as context.** The source is the message being linked. The thread's root, its last few messages and the thread's current links go on the card as context. They are never concatenated into the source text, as `org-index.ts` does today. Evidence: judging the thread as source linked 15/15 off-topic replies and 15/15 explicit switches to the thread's PR. Judging the message alone missed 30/30 continuations.
3. **"Continues the thread?" question.** When the thread already has a link, ask one Noul: does this message continue the conversation about that work item? If yes and nothing else in the message points elsewhere, the message inherits the thread's work item at the Noul's confidence. If no, the message goes through step 4 on its own. Inheritance is a feature with its own confidence, never a rule (linking-research §1).
4. **Listwise work-item pick.** Candidates are the baseline shortlist unioned with dense@5 neighbours, grouped by work item. One Choice per message picks exactly one work item or none, over cards that carry the title, body, member PR and ticket titles, author, participants and open, merge and close times. Pair it with a separate "any candidate fits" Noul (TypeSafe companion Noul) rather than a `none` option. Evidence (fixture gold, 48 links): listwise cut judge-yes false positives from 16–18 to 6–8 per run. Dense@5 lifts candidate coverage to 46/48. The `none` option cost recall on short continuations, which step 3 now handles.
5. **Exact target only on a clear winner.** Within the picked work item, choose a PR or ticket only when one candidate clearly beats its siblings: a margin over the runner-up, with the bar fitted on dev. Otherwise the link stays at work level. Evidence: even when the judge is handed the correct work item, it picks the right sibling only 73% of the time (oracle, fixture gold).
6. **Everything else is a suggestion.** Every non-structural link is an `inferred` suggestion until its rule passes the §7 gate. A pick below its calibrated `show` bar is not written.
7. **Ask when underspecified.** A message that refers to something only its author knows, such as "Ship that one if everyone agrees" or "the one I was just talking about", produces no link. Where the product has a surface for it, the message prompts the author. Evidence: bucket (e). No model or context in the as-of view resolves these.

Order of work: steps 1 and 2 first, because they are deterministic or restructure existing code. Then steps 3–5 behind the judge port, then calibration.

## 7. Gate for any auto-accept claim

No rule writes `auto`, and no report claims 95%, until a held-out set that no tuning has touched shows it per class. That set must be disjoint from L1/dev and must not be the sealed confirm split, which stays sealed for the final check. The bound is a one-sided 95% Clopper–Pearson lower bound ≥ 0.95. It is computed per class: ID-bearing exact, ID-bearing work, ID-free exact and ID-free work. Precision and recall are bounded separately, on failure-free rows, with any row that had a failed judge call counted as failed. Precision needs this many picks above the bar, and recall this many gold links:

| True rate | Links needed per class and metric |
|---|---|
| 100% (no errors) | 59 |
| 99% | 93 |
| 98% | 181 |
| 97% | 361 |
| 96% | 1,350 |

**Requirement: about 720 gold links**, 181 per class across the four classes at a planning rate of 98%, and enough picks above each bar to match. L1/dev has 53 exact gold links in total (48 on the fixture gold), 12 of them ID-bearing (8 on the fixture gold), so no dev result in this document can support a 95% claim. This is a bench gate. It comes before the receipt gate in linking-research ("How a rule earns auto-accept": ≥200 random real labels with a lower bound ≥0.97) and does not replace it. Synthetic sets can show a rule failing. Only the receipt on real labels can let a rule write `auto`.

## Spend and failures

Slug `stepback`, cap $1.50: **$0.2334 spent, 4,651 Jev attempts, 0 failed calls, $0 failed spend** (`results/arena/stepback/receipts.jsonl`, last entry). 65 completed runs; every L1 and synthetic run reported 0 failed rows and 0 failed judge calls. One live process at a time throughout.

## Reproduce

All commands run from `packages/ledger`.

Live (calls Jev, spends; needs the `ai` secrets loaded):

- Arms: `bun run arena --approach stepback --variant <arm> --tier L1 --split dev --repeat <n>`
- Oracle and synthetic: `bun bench/linking/stepback/live.ts oracle|synthetic <n>`

Offline (no Jev, no secrets, $0; do not load the `ai` secrets for these):

- Stored runs: the 36 per-row L1/dev result files are on `hoplite/linking-step-back--results` at `49a99f4bf0b11ee6bb0bb37e601bc46a3e1fe7e9`, under `packages/ledger/bench/linking/results/arena/stepback`. Extract them outside the working tree: `replay=$(mktemp -d)`, then `git archive 49a99f4b packages/ledger/bench/linking/results/arena/stepback | tar -x -C "$replay"`. Do not extract in place: the archive carries the results ref's old `summary.json` (the withdrawn 86/69 block), which would overwrite the tracked one, and the 36 run files fail `ultracite check`. Below, `$runs` is `$replay/packages/ledger/bench/linking/results/arena/stepback` and `$ledger` is this checkout's `packages/ledger`.
- Adjudicated-gold rescore (no Jev): `bun run arena:rescore "$runs"`. It prints `gold exact 53 work 53` and the `Adj.` exact and work columns of §1.
- Scoreboard and curves (no Jev): the script reads the runs relative to the current directory, so run it from the extracted copy: `cd "$replay/packages/ledger" && bun "$ledger/bench/linking/stepback/analyze.ts" <out.json>`. In `results/arena/stepback/summary.json`, the `raw.*` entries are the fixture gold (48 links, `analyze.ts` at `b06a214d`, not regenerated), the `adjudicated.*` entries are the adjudicated gold (53 links) regenerated at this head, and `buckets` are the §2 fixture-gold counts. Its `gold` block says the same.
- Errors and buckets (no Jev), also from `$replay/packages/ledger`: `bun "$ledger/bench/linking/stepback/errors.ts" <arm> <n> <out.json>`, then `bun "$ledger/bench/linking/stepback/buckets.ts" <files…>`. At this head both read the 53-link gold, so they do not reproduce the §2 table; that needs `b06a214d`.

## Checks

Two test commands, with different claims. `bun test` in `packages/ledger` is the regression suite: with `LEDGER_OPEN_CONFIRM` unset it skips every test that opens the spent or sealed confirm split, but its always-on disjointness guards build the paired-bench holdout corpus and walk the spent split's template text in process, printing and scoring nothing on a pass, so it is not a no-holdout-load run. `bun run test:dev` is the dev-only entry: it runs only the 18 files listed in `bench/linking/arena/dev-guard.ts`, and only after a static check of everything they import refuses nothing. The check (`devRefusals`) walks imports from the listed files through this package and any workspace package, plus the two race scripts the lock and spend-ledger tests spawn, and refuses: a path to a gold, corpus, fixture, confirm or holdout module; an import it cannot resolve; a data file other than `arena/caps.json` and `results/jev-spend.json`; and any walked file that imports a file, process, module-loading or worker API, calls `Bun.file`, `Bun.spawn` and the like, or uses a computed `import()` or `require`, unless that file is on the reviewed list with a matching sha256. Twelve files are on that list, each with the reads it was reviewed for (temp dirs, caller-supplied lock, ledger and cache paths, `src/postgres/schema.sql`); editing one makes the check refuse until it is re-reviewed and re-pinned. `arena/dev-guard.test.ts` runs in the regression suite and asserts that the 18 files pass and that control files with a literal restricted import, a computed import, a `Bun.file` read, a `Bun.spawn`, an unresolved specifier and a workspace re-export are each refused. What it does not prove: it is a lexical scan, not a sandbox. It does not look inside installed third-party packages, cannot see file access written in a form its patterns miss, and for the twelve reviewed files it pins their content, not the paths they open at run time, which rest on the review. It is not called a strict no-read check until both auditors pass it. "Dev data only" above covers every run, score and analysis in this doc; for tests it is claimed for `test:dev` only, within those limits.
