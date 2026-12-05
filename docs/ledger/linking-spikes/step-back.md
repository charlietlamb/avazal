# Linking step-back: what is going wrong

Status: provisional. Dev data only (L1/dev, 93 focals, and spike 1's 150-focal synthetic context set). Nothing here read, scored or loaded the confirm split, holdout or L4. Scoring base: arena `d230ee69` on `hoplite/ledger-linking` (#1275, both auditors passed). Branch: `hoplite/linking-step-back`.

## Summary

1. **The 7%–74% spread is not a scorer bug.** Rescored live on one scorer, one 93-focal set and one failure rule (36 L1 runs, 0 failed rows, 0 failed judge calls), the arms still range from 8% to 74% exact recall. They differ in what they let the judge see: context arms use a strict lexical shortlist and judge the lone message (8–13% recall), dense@5 hands the judge everything (72% recall at 40% precision), and the baseline sits between. Two old numbers were not comparable: the judge spike's P .86 / R .25 applied a 0.70 bar, and the old caches could not be replayed (absent, and the spike runners no longer typecheck against the merged arena), so every arm was rerun live.
2. **About 40% of the baseline's errors are the dev gold, not the linker.** Of ~33 errors per baseline run, 16 are ambiguous or wrong gold (word-for-word twin PRs with different gold, a ticket and its PR both correct but only one labelled, companion PRs labelled as implementing the ticket), 2 are gold PRs that are not visible at the as-of time, and 2 are messages a careful human could not link ("Ship that one if everyone agrees"). With a 33-entry adjudication overlay the baseline goes from 65/67 to 86/69 exact P/R.
3. **The real linker defects are three, and none is the model size.**
   - *Unit of decision.* The baseline judges the whole Slack thread (`org-index.ts` concatenates the messages; `candidates.ts` uses that as the source) but is scored per message. On the synthetic context set it links every reply in a thread to the thread's PR: 30/30 continuations right, but 15/15 off-topic replies ("The kettle in the break room is back") and 15/15 explicit topic switches wrong. The context spike fixed switches (18–20 of 45) but lost every continuation, because it judged the message alone.
   - *Deterministic links missing from the shortlist.* `Refs https://…/pull/127`, `Duplicate of FORM-33` and a revert are never candidates for the baseline (4 of its 7 "not retrieved" misses are ID-bearing). The structure arms already get ID-bearing links at 97–100% recall.
   - *Shared-vocabulary decoys pass the pairwise judge.* "The calendar team lunch moved; don't set a reminder for the old slot" is linked to the reminder PR and ticket. Pairwise Nouls let 11–13 such false positives through per run. A listwise "pick one or none" judge cuts that to 3.
4. **95% precision and recall on everything is not reachable on what a message shows**, and it cannot be demonstrated on this dev set at all. ID-bearing and structural links look reachable. ID-free work-level links reach ~90% precision at ~75% recall. ID-free exact targets cap well below 95/95: even when the judge is *handed the correct work item*, it picks the right PR among siblings only 73% of the time. To show 95% with 95% confidence needs ≥59 links per class with zero errors, ~181 if the true rate is 98%, and ~361 at 97%; L1/dev has 8–12 ID-bearing gold links.

## 1. One scoreboard

Every arm is in `packages/ledger/bench/linking/approaches/stepback`, run as `bun run arena --approach stepback --variant <arm> --tier L1 --split dev --repeat 1..3`, scored by `arena/score.ts`. Work for arms that emit only exact links is `workFromExact` (the work item of each exact pick). Fixture gold: 48 exact links (40 ID-free, 8 ID-bearing) and 44 work items. Adjudicated gold (overlay in `stepback/adjudication.ts`, applied at score time only): 46 exact (34 ID-free, 12 ID-bearing). The same labels are proposed as a fixture change in a separate PR on `hoplite/linking-dev-gold-adjudication`. That PR's scorer, unlike this overlay, does not rewrite an emitted relation to match the gold edge. Rescoring the stored runs with it ($0) gives the same numbers for baseline, listwise, pairwise and structure. Agentic drops to 66/58 exact and dense@5 to 49/73, because both emit relations other than the gold edge's.

Mean of three live repeats, P/R in %:

| Arm | Exact | Work | ID-free exact | ID-free work | ID-bearing exact | Adj. exact | Adj. work | Adj. ID-free exact | Adj. ID-free work | Adj. ID-bearing exact | Failed rows/calls |
|---|---|---|---|---|---|---|---|---|---|---|---|
| baseline (semantic+manifest+judgeall) | 65/67 | 70/70 | 66/68 | 71/71 | 63/63 | 86/69 | 88/68 | 84/78 | 86/79 | 100/42 | 0/0 |
| listwise (new: pick one or none) | 65/58 | 70/59 | 70/65 | 77/67 | 36/25 | 90/59 | 92/57 | 89/74 | 92/73 | 100/17 | 0/0 |
| listwise + companion Noul, 0.7 bar | 73/15 | 90/20 | 69/15 | 88/21 | 100/13 | 100/15 | 100/17 | 100/18 | 100/20 | 100/8 | 0/0 |
| judge-pairwise (workJudge+exactJudge) | 59/74 | 67/74 | 62/77 | 72/85 | 45/63 | 74/72 | 82/67 | 74/82 | 82/88 | 71/42 | 0/0 |
| retrieval-dense@5 | 40/72 | 51/81 | 41/73 | 47/77 | 34/63 | 56/84 | 59/87 | 50/84 | 51/86 | 86/83 | 0/0 |
| structure-full-exact | 56/62 | 56/75 | 52/54 | 53/69 | 67/100 | 71/71 | 66/78 | 61/61 | 56/72 | 100/100 | 0/0 |
| structure-flat | 59/58 | 65/70 | 56/51 | 65/65 | 66/96 | 76/67 | 79/76 | 67/57 | 70/68 | 100/97 | 0/0 |
| structure-always-review | 63/55 | 57/77 | 64/52 | 54/72 | 59/71 | 81/64 | 66/80 | 74/58 | 57/76 | 100/81 | 0/0 |
| agentic-static | 47/46 | 79/43 | 59/50 | 81/47 | 15/25 | 81/70 | 98/43 | 75/59 | 98/50 | 92/100 | 0/0 |
| agentic-cascade | 48/47 | 79/42 | 60/51 | 81/46 | 15/25 | 81/70 | 98/42 | 75/60 | 98/49 | 92/100 | 0/0 |
| context-work-card | 52/13 | 38/7 | 92/9 | 33/6 | 31/29 | 100/24 | 50/10 | 100/11 | 33/7 | 100/61 | 0/0 |
| context-plain | 46/8 | 45/8 | 100/4 | 37/6 | 32/25 | 100/17 | 43/7 | 100/5 | 33/7 | 100/53 | 0/0 |

Repeat spread is small: baseline exact 64–66 / 67–69, listwise 63–67 / 56–60, pairwise 57–60 / 73–75, dense@5 39–41 / 71–73.

**Every discrepancy against the spike reports:**

| Spike number | Rerun | Why they differ |
|---|---|---|
| Baseline 65–67 / 65–69 | 65/67 | Same. |
| Dense@5 recall 69–73, P ~39 | 40/72 | Same. Candidate set: the judge sees 5 dense neighbours per kind, and its pairwise yes/no lets siblings and decoys through. |
| Structure full-exact 58/64, work 56/75 | 56/62, 56/75 | Same within repeat noise. |
| Judge alone P .86 R .25 | 59/74 | **Decision policy.** The spike applied a 0.70 confidence bar; the arena scores the approach's own picks. On the rerun's curve, thresholding near 0.7 gives a similar high-precision, low-recall point. |
| Agentic static 45/47 | 47/46 | Same. |
| Context plain 6.9% recall | 8% | Same. **Candidate set and unit**: a strict lexical shortlist plus judging the lone message. Its precision is 100% on the adjudicated gold. |
| Context synthetic 100% P at 40% R | 100% P, 26–27% exact R, 30% work R | Same arm, different spike scorer (per-family hits). |

The denominator is the same in every row (93 focals; 48 exact, 44 work), abstentions count as no pick, and a row with any failed judge call is failed and excluded (arena head after `4415e448`). No row failed in any run.

## 2. Error analysis (L1/dev)

Each exact miss and false positive was classified by `stepback/errors.ts` and `stepback/buckets.ts`, with the subjective buckets (d, e) taken from the adjudication overlay. Counts per run, three repeats:

| Bucket | Baseline | Listwise | Pairwise judge |
|---|---|---|---|
| (a) target not retrieved (miss) | 7, 7, 7 | 7, 7, 7 | 7, 7, 7 |
| (b) judge said no or low (miss) | 1, 1, 2 | 5, 7, 5 | 0 |
| (b) judge said yes to a wrong target (FP) | 2, 2, 2 | 3, 3, 3 | 11, 13, 11 |
| (c) decision policy or threshold (miss) | 0 | 1, 0, 0 | 0 |
| (c) policy kept a judge-less pick (FP) | 3, 3, 3 | 0 | 0 |
| (d) gold ambiguous, wrong or several valid (miss) | 4, 3, 3 | 3, 3, 3 | 1, 2, 1 |
| (d) gold ambiguous, wrong or several valid (FP) | 13, 12, 12 | 12, 13, 11 | 13, 13, 13 |
| (e) focal plus as-of view lacks the information (miss) | 2, 2, 2 | 2, 2, 2 | 2, 2, 2 |
| (f) scorer or fixture artifact (miss) | 2, 2, 2 | 2, 2, 2 | 2, 2, 2 |
| Total | 34, 32, 33 | 35, 37, 33 | 36, 39, 36 |

Work-level errors are mostly the same events: 3 of the baseline's ~17 exact false positives already hit the right work item, and every (d) case below is same-work-item.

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
  - FP (pairwise): "Could the warehouse crew move the handheld charging station?" → `pull/51021` "Replay queued warehouse scans after shift handoff"
  - FP (pairwise): "Do the captions for the launch reel need a second proofread?" → `CAPTIONS-51031` "Prevent subtitle drift after seeking backwards"
  - FP (pairwise, ID-bearing): "Billing is live. Shipped: …/pull/302 …" → `pull/306` (a PR the deploy note does not list)
  - Miss: "Down in the loading bay the reader loses signal…" → `WAREHOUSE-51021` "Keep scan order when the handheld reconnects" (retrieved, scored low)
- (c) policy (baseline keeps feature-only picks the judge never saw)
  - "For the incident drill, hand out the empty shard map printout." → `pull/407` "Roll back the empty shard map"
  - "Status panel update: the crane operator swapped lunch shifts." → `pull/62` "Throttle crane status updates in the operator panel"
  - "Could the warehouse crew move the handheld charging station?" → `pull/51021`
- (d) gold ambiguous, wrong or several valid
  - Regression twins: an abandoned PR and the primary PR have the same title and body (`pull/51013` and `pull/51014`, "Invalidate reminder jobs after an appointment moves"), both open at the as-of time; gold names one. Picking the other scores a miss and a false positive. Four groups.
  - "Please make a refresh harmless; counting the repeated voucher charges won't prevent them." → `linear:CART-79` "Stop reapplying vouchers on page reload": the message describes the ticket's problem; gold labels only the PR.
  - "The shard map is empty. Restore the previous shard assignments…" → `SEARCH-401` "Incident: every query returns an empty page": the incident ticket and the rollback PR are both right.
  - "Picking up the invitation cutover… keep accepting the previous signature until pending links…" → `SIGN-28` "Rotate invite secret without breaking pending links": restates the ticket.
  - "The address stays now. Can the helper show what a valid postcode looks like?" → `FORM-33`: "the address stays now" is about FORM-33's fix.
  - Companion PRs `pull/51002` "Instrument checkout authorization failures", `pull/51012` "Expose reminder delivery metrics…", `pull/51022` "Show replay progress…" are gold `implements` of the ticket; they support the work but do not implement it.
  - `paired-suite.ts` drops every `pr→pr` gold edge in the regression orgs, including follow-up PRs whose body says "Follow-up to <primary URL>".
- (e) insufficient evidence
  - "I've heard enough. Ship that one if everyone agrees." → `pull/310` (`prior-channel-root`)
  - "Can someone take the one I was just talking about?" → `pull/64` (`prior-author-posts`)
- (f) artifact
  - "It should paint from disk before trying the network." → `pull/48`: gold PR not in the as-of view.
  - "Picking up the invitation cutover…" → `pull/95`: gold PR not in the as-of view.

**Careful-human ceiling (estimate, not a second annotation).** On the fixture gold, a careful human reading only the message and the as-of view loses the 2 (e) and 2 (f) links and can only guess between word-for-word twins, so exact recall caps at about 40–42 of 48 (83–88%), and precision is capped by the same twins. On the adjudicated gold the ceiling is about 44 of 46 (96%) exact recall. The (e) cases are unreachable at any model strength: the right move is to ask the person or abstain.

## 3. Ceiling and upgrade experiments

All live, paired against the baseline on the same focals, three repeats each, 0 failed rows and 0 failed calls in every run.

**(i) Listwise vs pairwise.** "Pick exactly one candidate or none" over full cards (title, body to 1,500 characters, author, participants, opened, merged and closed times) per kind. On fixture gold it matches the baseline's precision (65) at lower recall (58 vs 67). On adjudicated gold it has the best balanced precision (90/59 exact, 92/57 work; 89/74 and 92/73 ID-free), and its judge-yes false positives drop from 11–13 (pairwise) to 3. It loses recall because "none" wins on short continuations. The TypeSafe companion-Noul pattern (Choice without "none", plus a separate "any candidate fits" Noul, both ≥ 0.7) is very conservative: 100% adjudicated precision at 15% exact and 17% work recall. A first run of it scored zero picks because of a bug in this branch (a Noul answer is keyed by its question name, not `name/criterion`); after the fix the same cached calls were rescored at $0.
On the synthetic set (150 focals, all with conversation; 90 exact and 105 work gold), means of three repeats:

| Arm | Exact P/R | Work P/R | Continuations (30) | Switches (45) | Off-topic picked (15) |
|---|---|---|---|---|---|
| baseline | 36/52 | 47/59 | 30 | 5–6 | 15 |
| listwise | 40/51 | 50/55 | 30 | 2–4 | 15 |
| listwise + companion | 69/9 | 69/7 | 6–9 | 0 | 3–4 |
| context-plain | 100/26 | 100/29 | 0 | 18–20 (exact) | 0 |

**(ii) Stronger model.** Not available. The arena already calls `jev-1.14.0`, the newest model in the TypeSafe docs; production `JEV_MODEL` defaults to `jev-1.13.0` (`src/links/jev-judge.ts`). System One exposes no reasoning, temperature or seed controls, and no System Two or reasoning endpoint is documented. The plan's stage 5 cascade needs a different provider and its own disclosure, so it was not run. Evidence against model size being the main limiter: the oracle below.

**(iii) Oracle context.** Listwise judge given the gold work item's visible member cards (an upper bound on what context buys): exact 73/69 (ID-free 78/80), work 100/80, identical across three repeats. Knowing the work item makes work links perfect but leaves exact choice among siblings at 73% precision. On the synthetic set the conversation is the context, and it cuts both ways (above).

**(iv) Precision–coverage.** Best in-sample coverage (recall) at precision ≥ 95%, thresholding each arm's own confidence, fixture · adjudicated gold:

| Arm | Exact | Work | ID-free exact | ID-free work | ID-bearing exact | ID-bearing work |
|---|---|---|---|---|---|---|
| baseline | 4 · 4 | 4 · 4 | 5 · 5 | 5 · 6 | 62 · 41 | 62 · 41 |
| listwise | 11 · 42 | 17 · 52 | 11 · 45 | 18 · 70 | 12 · 16 | 12 · 16 |
| judge-pairwise | 8 · 67 | 1 · 63 | 2 · 76 | 1 · 82 | 50 · 41 | 20 · 16 |
| structure-full-exact | 0 · 0 | 0 · 0 | 0 · 0 | 0 · 0 | 0 · 100 | 0 · 91 |
| agentic-cascade | 0 · 53 | 6 · 42 | 6 · 32 | 26 · 48 | 4 · 97 | 12 · 25 |

The 97% and 99% columns equal the 95% column or are lower (see the curves page). These points are in-sample: the threshold is picked on the data it is scored on. With a one-sided 95% Clopper–Pearson lower bound on precision instead, **every arm's coverage is 0 at all three targets**: no operating point has enough picks. Only one claim is defensible: the pairwise judge's confidence ranks well once the gold is fixed (67% adjudicated exact coverage at ≥ 95% in-sample precision). That ranking is the thing to calibrate on a held-out set.

## 4. Research audit

What `linking-research.md` recommended and the spikes did not implement or test faithfully:

1. **Error analysis first.** None of the five spikes classified errors before tuning, so the gold problems (40% of baseline errors) went unseen ([Hamel Husain, evals FAQ](https://hamel.dev/blog/posts/evals-faq/why-is-error-analysis-so-important-in-llm-evals-and-how-is-performed.html); [OpenAI evaluation best practices](https://developers.openai.com/api/docs/guides/evaluation-best-practices): validate the grader against human labels before optimizing).
2. **"Link the conversation, not the lone message" (§1).** The research makes the conversation the *context* and asks a `same-conversation` Noul per message so a reply that changes subject gets its own links. The baseline instead makes the conversation the *source*, so every reply inherits; the context spike judged the message without the conversation. Neither built the design, and the synthetic set shows each failure mode at 15/15. Cognition's point is about passing decisions forward, not merging inputs ([Don't build multi-agents](https://cognition.com/blog/dont-build-multi-agents)).
3. **Generic judge (§4): Noul rows, companion Noul and a relation Choice in shuffled order.** The spikes used one or two Nouls per pair. The companion Noul was first tested here ([companion Noul](https://docs.typesafe.ai/patterns/companion-noul), [Noul](https://docs.typesafe.ai/primitives/noul)). Shuffled order and the per-row Nouls are still untested.
4. **Selection rather than pairwise matching.** Wang et al. find that *selecting* among candidates beats independent pairwise matching for LLM entity matching ([Match, Compare, or Select?](https://arxiv.org/abs/2405.16884)). No spike did this before the listwise arm here. It improves precision; recall needs the "none" bias fixed.
5. **Calibration (§7).** "Confidence is not correctness until it is calibrated on labels" ([TypeSafe confidence](https://docs.typesafe.ai/confidence)). No spike fitted Platt on one set and scored on another; every bar was chosen on dev.
6. **Strong model only for the middle band (§5).** Untested: no reasoning model is available through Jev, and the agentic spike reused Jev System One ([SDE cascade](https://docs.typesafe.ai/cookbooks/sde_cascade)). Peeters et al. found that strong general models match well zero-shot and smaller ones need demonstrations or fine-tuning ([Entity matching using LLMs](https://arxiv.org/abs/2310.11244)), so a few confirmed links as examples is a cheaper test than a new model.
7. **Cards (§2) and contextual summaries (2a).** Work-item cards with member PR titles, file paths and people, and model-written summaries, were not tested. Anthropic reports contextual retrieval cut top-20 retrieval failures from 5.7% to 2.9% ([contextual retrieval](https://www.anthropic.com/news/contextual-retrieval)). Retrieval is not the main gap here (dense@5 covers 46/48), so this is lower priority.
8. **Seven signals fused to top 5 (§3).** `usual`, `people` and `recent` need trusted history; L1 has none (0 focals), so they cannot be measured on L1. Bounded parallel lookups ([SWE-grep](https://cognition.com/blog/swe-grep)) were tried by the agentic spike without a stronger model.
9. **Bounds per class (§ measures).** The research asks for one-sided Clopper–Pearson bounds per scenario. The spikes report point estimates; at L1's size those bounds are far below 0.95 (§3 iv).
10. **Entity alignment's review band.** TypeSafe's closest analogue routes a middle band to curators, and even its merge recommendations disagreed with the reference 16% of the time ([entity alignment](https://docs.typesafe.ai/cookbooks/entity_alignment)). Suggest-and-review is normal for this task; 95% auto-accept on ID-free exact links has no published precedent.

## 5. Distance to 95% and recommendation

Charlie's target: 95% precision **and** recall per class, on failure-free rows. Best arm per class, adjudicated gold (fixture gold in brackets):

| Class | Best arm | P/R now | Distance to 95/95 | What closes it | Realistic ceiling from the message |
|---|---|---|---|---|---|
| Deterministic and structural (ID, URL, branch, manifest, thread reply) | structure-full-exact | 100/100 on 12 links [67/100] | At target on tiny n; unproven | Add `Refs <URL>`, `Duplicate of KEY` and revert edges to the shortlist as structural candidates (4 of the baseline's 7 retrieval misses); stop dropping `pr→pr` edges in `paired-suite.ts` | 99/≥95 |
| ID-bearing semantic | agentic / structure-flat | 92–100/97–100 [66/96] | ~0–5 P | Same as above, plus a listwise pick when a message cites several PRs (the billing deploy) | 95/90–95 |
| ID-free work | listwise 92/73; pairwise 82/88; baseline 86/79 | −3 P / −22 R (listwise) | Message-level unit with the conversation as context and a same-conversation question; union dense@5 into the shortlist; judge the work item first | 90–95 / 75–85 |
| ID-free exact | listwise 89/74; baseline 84/78 [66/68] | −6 to −11 P / −17 to −21 R | Link the work item first and the exact PR second, and treat twins and ticket-vs-PR as the same work item in scoring; the remaining sibling choice is the hard part (oracle: 73% even with the work item known) | 85–90 / 65–75; 95% precision only at roughly 30–45% coverage, with the rest as suggestions |
| With conversation (synthetic) | context-plain 100/26 exact; baseline 36/52 | −59 P (baseline) or −69 R (context) | The §1 design: message as source, thread as context, a per-message continue-or-switch question | Not measurable on L1 (3 focals with conversation) |

Per error bucket: (a) not retrieved closes with structural refs and the dense@5 union; (b) judge errors close with listwise selection (FPs 11–13 → 3) and, untested, a stronger model or examples; (c) policy errors close by requiring a judge verdict for ID-free picks; (d) gold errors close with the fixture fix and by scoring twins, sibling tickets and PRs at work level; (e) only closes by asking the person; (f) is a fixture fix.

**Architecture with the best precision at measurable coverage:** see §6.

**Ship tonight (suggestions only, auto-accept off):** deterministic and structural links as today, and the baseline arm's ID-free picks as *work-item* suggestions, not exact-PR claims. Do not ship the context arms (8–13% recall) or dense@5 alone (40% precision).

**Later:** land the gold fixes (separate fixture change, for audit); build the message-unit and same-conversation design; listwise work-first selection with a fixed "none" bias; fit Platt on dev and score on a held-out set; test a stronger reasoning model for the middle band once one has a disclosure.

**Held-out sample size:** see §7.

## 6. Design: recommended linker

This is a bench design for the linker build (thr_337882f0433a49579c4a5d131bb440a3, B-P4b) to implement against. It changes no production code and no plan section. Each step names the evidence for it.

1. **Structural first.** Owner-recorded and system keys decide alone: ticket key or PR URL in a title, body or branch, `Fixes`/`Refs <URL>`, `Duplicate of KEY`, a revert's `This reverts`, deploy manifests, merge and deploy SHAs, and the Slack thread key. These are written as candidates *and* links before any model runs. Evidence: structure arms reach 100/100 on adjudicated ID-bearing links. 4 of the baseline's 7 retrieval misses are `Refs <URL>`, `Duplicate of KEY`, follow-up and revert edges that never reached its shortlist.
2. **One decision per message, with the thread as context.** The source is the message being linked. The thread's root, its last few messages and the thread's current links go on the card as context. They are never concatenated into the source text, as `org-index.ts` does today. Evidence: judging the thread as source linked 15/15 off-topic replies and 15/15 explicit switches to the thread's PR. Judging the message alone missed 30/30 continuations.
3. **"Continues the thread?" question.** When the thread already has a link, ask one Noul: does this message continue the conversation about that work item? If yes and nothing else in the message points elsewhere, the message inherits the thread's work item at the Noul's confidence. If no, the message goes through step 4 on its own. Inheritance is a feature with its own confidence, never a rule (linking-research §1).
4. **Listwise work-item pick.** Candidates are the baseline shortlist unioned with dense@5 neighbours, grouped by work item. One Choice per message picks exactly one work item or none, over cards that carry the title, body, member PR and ticket titles, author, participants and open, merge and close times. Pair it with a separate "any candidate fits" Noul (TypeSafe companion Noul) rather than a `none` option. Evidence: listwise cut judge-yes false positives from 11–13 to 3 per run. Dense@5 lifts candidate coverage to 46/48. The `none` option cost recall on short continuations, which step 3 now handles.
5. **Exact target only on a clear winner.** Within the picked work item, choose a PR or ticket only when one candidate clearly beats its siblings: a margin over the runner-up, with the bar fitted on dev. Otherwise the link stays at work level. Evidence: even when the judge is handed the correct work item, it picks the right sibling only 73% of the time.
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

**Requirement: about 720 gold links**, 181 per class across the four classes at a planning rate of 98%, and enough picks above each bar to match. L1/dev has 48 exact gold links in total, 8–12 of them ID-bearing, so no dev result in this document can support a 95% claim. This is a bench gate. It comes before the receipt gate in linking-research ("How a rule earns auto-accept": ≥200 random real labels with a lower bound ≥0.97) and does not replace it. Synthetic sets can show a rule failing. Only the receipt on real labels can let a rule write `auto`.

## Spend and failures

Slug `stepback`, cap $1.50: **$0.2334 spent, 4,651 Jev attempts, 0 failed calls, $0 failed spend** (`results/arena/stepback/receipts.jsonl`, last entry). 65 completed runs; every L1 and synthetic run reported 0 failed rows and 0 failed judge calls. One live process at a time throughout.

## Reproduce

From `packages/ledger`, with the `ai` secrets loaded:

- Arms: `bun run arena --approach stepback --variant <arm> --tier L1 --split dev --repeat <n>`
- Oracle and synthetic: `bun bench/linking/stepback/live.ts oracle|synthetic <n>`
- Scoreboard, curves and adjudicated rescoring (no Jev): `bun bench/linking/stepback/analyze.ts <out.json>`
- Errors and buckets (no Jev): `bun bench/linking/stepback/errors.ts <arm> <n> <out.json>`, then `bun bench/linking/stepback/buckets.ts <files…>`
