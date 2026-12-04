# Ledger linking

How the ledger connects a Slack thread, a PR, a ticket, a deploy, an agent session and a person, and how it says how sure it is. This is the linking pipeline, the Jev judge, the evaluation and the decisions they imply. Storage (link assertion log, current-view projection, work-item tables, identity log, the shared `ledger.edges` read projection) is owned by `docs/ledger/data-model.md` (data-model thread, draft #1220); this doc only states what the pipeline emits into it.

Every number is labelled **measured** (produced by a command in [Reproduce](#reproduce) on this branch) or **inferred** (arithmetic or judgement from measured inputs). Truth labels come from the fixture generator, never from linker rules. Dev and test splits share no phrasing templates (`hard-set.test.ts` checks this); all quality numbers are on the test split unless stated.

## Recommendation in plain terms

1. **Links are ledger events.** Every link is an append-only assertion or retraction with a tier, a confidence, evidence, a linker version and an org sequence number. A correction is a new assertion, so "links as of seq N" is the same fold stopped at N. Human decisions outrank machines whatever order they arrive in, and a human rejection blocks the pair of endpoints for every relation.
2. **Deterministic first, Jev only for what rules can't settle.** Writer refs, structural evidence (closing words, repo-scoped branch keys, thread replies, commit SHAs, session payloads) and blocking settle most links for free. A fitted scorer then accepts clear cases, abstains on hopeless ones, and sends only the middle band to Jev, one source with its candidates per call.
3. **A bare URL or key in chat is a mention, not a link.** It never merges work items. Only structure, the judge or a person promotes it.
4. **Work items are first-class.** Trusted links accumulate into a long-lived work item (Charlie's "one long running link"). It opens, merges (keeping the older ID), splits, closes and reopens as ledger events. A deploy `ships` many work items without merging them.
5. **Unsure links are suggestions** until Charlie decides otherwise (options in [Confidence](#confidence-options-for-charlie)). Triggers never follow them. Raw Jev scores are not probabilities: at a 0.8 bar real Jev was 77% precise on hard cases.
6. **People join automatically only on hard proof** (verified email or sign-in). Jev proposals go to an admin in the people view; real Jev got 3 of 4 proposals right with badly calibrated confidence, so none apply automatically.
7. **Cost is not the constraint; precision and disclosure are.** Synthetic Jev cost is about $0.004–$0.008 per 1k events (this branch's noisy fixture at the top, the #1219 scenario lab at the bottom), about $114 per org-month at 500k events a day on the provider's input-only pricing ($119 if output were charged at the input rate). The binding issues are that about a quarter of events in a noisy stream reach the judge, and that zero data retention with TypeSafe is unverified.

## Pipeline

```
event ─▶ writer refs ───────────────────────────────▶ verified / asserted
      ─▶ structural extraction ─────────────────────▶ extracted (bridge or shared)
      ─▶ free-text URLs, keys, numbers ─────────────▶ extracted `mentions` (never bridges)
      ─▶ candidate generation + blocking (org, time, people, rare terms, caption numbers)
            ─▶ scorer ─▶ accept (clear margin) ──────▶ inferred, decided without Jev
                      ─▶ abstain (below floor) ──────▶ nothing
                      ─▶ judge band ─▶ Jev ──────────▶ inferred with judge evidence
                                      ─▶ fails/abstains ▶ prior decision carried forward
      ─▶ effective view (human first, then tier, then seq) ─▶ work-item membership
```

**Entry point.** `runLinker(inputs, options)` from `@avazal/ledger/links` is an Effect that requires `LinkPolicy` and `LinkJudge` and returns rows (each decodes against `LinkAssertion`), decisions, identity decisions, per-call records and usage. Options: `members`, `context` (earlier events for candidates, never re-emitted), `prior` (current view to revise against), `useEnvelopeRefs`, `freeText` (`mention` or `extract`), `groupsPerCall`, `batchMargin`, `concurrency`, `groupFilter`, fitted `weights`/`stacker`, and `ablate` (`identity`, `inference`, `judge`). Judges: `FakeJudgeLive` (deterministic, used by tests), `JevJudgeLive` (reads `TYPESAFE_API_KEY`), wrapped by `budgetedJudge` (atomic reservation per call) and `cachedJudge` (keyed by prompt version, model and input hash). The scenario lab (#1219) calls this entry point.

**Explicit extraction.** GitHub closing keywords, Linear/Jira-style keys in branch names and titles, Slack `thread_ts` replies, commit SHAs, and agent-session payload fields (`prUrl`, `branch`, `repo`) become `extracted` links with a per-method prior measured on dev. Branch keys are scoped by repo and a commit joins only the PR open on that branch at commit time. An explicit URL in a session payload wins over a branch match. Deploys keep `ships`, which is shared and never merges.

**Mentions.** URLs, keys and `#123`/`PR 123` numbers in free text (including video captions) become `mentions` rows at low confidence. They feed candidate generation but never bridge. The data-model bench measured why: making them bridge cut #1217 node precision from 99.1% to 90.5% (data-model thread, measured there).

**Blocking.** Candidates are restricted to the source's org, a time window around the source, the same repo for numbers, shared people, and rare shared terms (common words like `fix`, `billing`, `main` are down-weighted). A standup naming three tickets or a thread about two PRs produces shared `touches`/`mentions` rows; it clusters only when exactly one candidate anchor remains.

**Scoring.** A logistic model over explainable features (title and body term cover, rank and margin, explicit number, number ambiguity, hedge and question cues, time gap, author overlap, closed-before) fitted on dev. A stacker combines the scorer and Jev's answer. Routes: abstain below 0.08, accept when the top score clears the judge bar and leads the runner-up by 0.6, otherwise judge.

**Judging.** Jev sees one source and its blocked candidates, one yes/no question per candidate with "none" allowed. Answers are validated against the candidate set; anything missing is an abstain. A failed, refused (budget) or abstained call changes nothing: the prior decision is carried forward and nothing is retracted. Identity prompts send booleans ("commit email is theirs", "shares N work items"), never raw emails.

**Revision.** `revise(prior, run)` appends assertions for new or changed links (evidence or version changed) and retractions only when a successful re-judge says no. `currentView(log)` folds by seq with human decisions sticky; `membership(log)` derives work items from the effective view, so a rejected link can never create membership.

## What the pipeline emits

Shared contract with data-model.md (agreed in shared context): one org sequence for events, links and identity; tiers `verified | asserted | extracted | inferred | confirmed | rejected`; `organizationId` on every row; `key = sha256([from, to, rel])` for envelope refs too, so a human can reject a wrong writer ref; lifecycle events `avazal.work.opened | closed | reopened | merged | split`.

| Field | Meaning |
|---|---|
| `from`, `to`, `rel` | Endpoints and relation. Bridging: `fixes`, `implements`, `refs`, `child_of`, `reply_to`, `discusses`, `merged_as`, `from`, `part_of`. Shared (never merge): `ships`, `touches`. Context: `mentions`. |
| `tier` | How it was made. Precedence: confirmed/rejected (human) > verified/asserted > extracted > inferred. |
| `confidence` | For `extracted`, the method's measured dev precision. For `inferred`, the stacked score. Comparable only within one `linkerVersion` until calibrated per model version. |
| `method` | `closing-word`, `branch-key`, `branch`, `thread`, `sha`, `session`, `url`, `key`, `pr-number`, `score`, `judge`, `work-cluster`, `human`. |
| `evidence` | Source event id, matched field and span, feature weights, judge answer and question id, call id. |
| `linkerVersion` | Fixed-length hash of linker, scorer, prompt and model versions; the readable parts are stored separately. |
| `op` | `assert` or `retract`. Retractions only follow a successful decision. |

## Work items

Charlie confirmed grouping into work items. A work item is a ledger entity `work:wrk_…` that links accumulate into. It answers "everything about this" with one membership lookup instead of a graph walk.

- **Open:** when a trusted anchor (PR, ticket, agent session) has no trusted bridge to an existing item.
- **Merge:** when a trusted bridge joins two items. The older persisted ID survives, the other gets `merged_into`, and `avazal.work.merged` is emitted. Under 500-event paging, 0 of 1,096 subjects changed ID (measured; was 12% at 72cfee6).
- **Split:** when a human rejection removes the last bridge between two parts. The detached part gets a new ID and `avazal.work.split`.
- **Close / reopen:** closes when every anchor is done (PRs merged or closed, tickets done); reopens on a new trusted event.
- **Never merges through:** `ships`, `touches`, `mentions`, inferred links (unless the confidence option says so), or anything a human rejected.

**Missed feedback at close** (not v1). On `avazal.work.closed`, look at thread messages in the item after the last commit. Ask Jev "is this a request about this PR that the PR did not implement?" only over trusted or confirmed membership. The Opus audit measured that over an unconfirmed thread link the question scored 0.52–0.61 against the wrong PR and 0.58–0.82 against the right one, so no threshold separates them on an untrusted link.

## Identity

Automatic joins only on a provider-verified email or sign-in: 41 of 41 correct (CI 91–100%), covering 38% of resolvable actors (measured, test split). Jev proposes the rest to an admin in the dashboard people view. On 50 identity cases real Jev proposed 4 joins and 3 were right (75%, CI 30–95%). Its answers were poorly calibrated (ECE 0.36, Brier 0.35; measured), so no Jev identity join applies automatically. Every join is a reversible `identity_log` assertion; a rejection is sticky like a link rejection. Bots and agents stay their own actors; with no verified email they never join a person automatically. Identity decisions are cached per actor, which cut calls under 500-event paging from 264 to 124 (measured; the full-batch run makes 50).

## Confidence options for Charlie

Charlie's call is still open ("some related confidence score… could get messy quick"). What a score means: **the probability that a person who saw the evidence would confirm the link**, fitted per `(model, prompt version)` on confirm/reject labels. Until enough labels exist it is fitted on the dev split. Uncalibrated, it is a rank, not a probability.

Where it gets messy, with the guard for each:

- **Drift across model versions.** Scores from different `linkerVersion`s are not comparable. Store the raw score and the calibrated probability, re-fit on every model or prompt change, and re-judge open items only.
- **Retractions.** A suggestion may disappear when new evidence lowers it. That is fine for suggestions, but a trigger must never have fired on it.
- **Weak links compound.** Two 0.8 links do not make a 0.8 path. Membership through inferred edges takes the minimum along the path, and only trusted edges merge work items.
- **Per-tenant thresholds.** Small tenants have too few labels. Use a global prior and graduate a tenant only when its own confirmations support it.

| | A. Suggestions only (current default) | B. Auto-accept above a calibrated bar | C. A, graduating per tenant and relation to B |
|---|---|---|---|
| Reads | Trusted links plus suggestions marked as guesses, with confidence, model and evidence | Links above the bar read as links, marked `inferred` | As A until graduated |
| Chains, "everything about this" | Trusted membership only; suggestions listed separately | Includes auto-accepted links | As A until graduated |
| Triggers | Never follow inferred | Opt-in per trigger above the bar | Opt-in only for graduated tenant/relation |
| UI | Confirm or reject in one click | Undo in one click | Both |
| Measured (test split) | Work items: precision 99.8%, recall 59.2% trusted; 99.5% / 87.8% counting suggestions | Fake judge with dev fit at bar 0.8: 95.9% link precision, 80.5% recall. **Real Jev answers at 0.8: 76.9% precision (CI 65–85%), 49% recall** | Graduate when the lower 95% bound of confirm ÷ (confirm + reject) ≥ 0.97 over ≥ 200 decisions |
| Showcase | Thread suggested to PR 6812 (0.97) and ticket (0.72); work item holds the PR only | At 0.8 the thread joins the PR's item; the ticket stays separate (0.72). At 0.6, PR, ticket and thread form one item | As A until the tenant graduates |

**Recommendation: C.** Start everyone on A, which keeps the "a wrong link is worse than a missing one" rule; let confirmations earn auto-acceptance per tenant and relation. B on raw Jev scores is not safe: real Jev was 77% precise at 0.8 and 88% at 0.9 on the cases that reach it.

## Reads and triggers

Default traversal and every trigger follow `verified`, `asserted`, `extracted` and `confirmed` bridging and shared relations, never `mentions`, `inferred` or `rejected`. The API and MCP return suggestions only when asked (`include=suggestions`), each with `tier`, `confidence`, `method`, `linkerVersion` and evidence, so an agent can say "probably related (0.72, judged by Jev 1.13)". Reads, chains and triggers must consume the same versioned link and membership state. The scenario lab (#1219) measured native chains passing 3 of 16 probes against 14 of 16 for its projection at 100k, because the native chain didn't see linker output (measured there).

## Jev cost model

**Measured inputs** (real Jev 1.13, 250 calls on synthetic text, this branch):

| Call kind | Calls | Input tokens/call | Output tokens/call | $/call (input tokens only) | p50 / p95 ms |
|---|---|---|---|---|---|
| Link, single source | 160 | 723.5 | 30.1 | $0.0000304 | 49 / 70 |
| Link, 4 sources batched | 40 | 2,120 (530 per source) | 108.5 | $0.0000890 | 53 / 68 |
| Identity | 50 | 621.3 | 38.6 | $0.0000261 | 48 / 85 |

Jev reports $0.042 per million input tokens, and [TypeSafe's pricing page](https://help.typesafe.ai/articles/5187202169-how-much-does-jev-cost) (cited by #1219) lists output as free. Every dollar figure in this document uses that basis: input tokens × $0.042 per million, output free. Where an upper variant is given, it also charges output tokens at the input rate, which adds about 4%. 0 of 250 calls failed, and none was retried (slowest call 119 ms, under the 200 ms first backoff).

**Calls per 1k events** (measured, routing doesn't depend on judge answers):

| Stream | Link calls / 1k | Identity / 1k | Stages |
|---|---|---|---|
| #1217 100k fixture (noisy, refs stripped) | 251 | 0 | judged 53,977, abstained 45,064, accepted 3 |
| Hard set, 4,158 events, one batch | 215 | 12 | judged 443, abstained 138, accepted 9 |
| Hard set, 500-event pages with cache | 232 | 30 | |

**Dollars** (inferred from the above; 30-day month, 251 single-source link calls per 1k events at $0.0000304 each, input tokens only. The upper variant also charges output at the input rate; the stress variant prices output at 4× input and adds 5% retries, neither of which the published pricing implies):

| Events per day | Jev calls per day | $ per 1k events | $ per org-month | Upper: output at input rate | Stress |
|---|---|---|---|---|---|
| 5k | 1,255 | $0.0076 | $1.14 | $1.19 | $1.40 |
| 50k | 12,550 | $0.0076 | $11.44 | $11.92 | $14.01 |
| 500k | 125,500 | $0.0076 | $114 | $119 | $140 |

**Reconciled with the scenario lab.** #1219 measured $0.0036–$0.0060 per 1k events on its 100k and 1M fixtures, on the same input-only basis, so the synthetic range is about $0.004–$0.008 per 1k events ($0.0036–$0.0076). Against the lab's 100k raw-event estimate, this branch sits at the top because its noisy fixture sends about 1.7× more calls per 1k events to Jev (251 vs about 145), and each call costs about 1.2× more ($0.0000304 vs $0.0000249, from 724 input tokens per link call vs the lab's 592). Neither figure comes from real Slack or GitHub text.

At 500k events a day that is 1.5 calls a second on average. At a 70 ms p95, four concurrent calls give about 57 calls a second of headroom. **Cost isn't binding; disclosure is.** About a quarter of a noisy stream's events (about 720 tokens of title and snippets each) leave Avazal, which is why ZDR is a prerequisite.

**Levers** (each with its precision cost):

| Lever | Saving | Precision cost | Verdict |
|---|---|---|---|
| Batch 4 sources per call | 26.7% input tokens (measured) | Scores moved by 0.064 on average and up to 0.38. Of 209 answers, 7 flipped at 0.5, 28 at 0.7 and 20 at 0.9. Chosen precision 85.9% vs 86.8% single (CIs overlap). Order-dependent answers per the auditors. Only these aggregates are stored (`batchDrift` in `jev-sample.json`); the 209 paired scores were not kept. | **Off.** If ever used, only for clear-margin sources and with its own calibration per batch shape |
| Cache by (prompt version, model, input hash) | Identity calls 264 → 124 under paging; link calls 965 → 964 because inputs grow with context | None; same answer | **On** |
| Re-judge only on new evidence | Prior decisions carried forward; 943 failed calls retracted 0 links (measured outage probe) | None | **On** |
| Cheaper first pass | The scorer is the first pass: 45,064 of 99,044 routed noisy-stream decisions abstain without a call | Measured in the eval | **On.** Jev is already the cheapest model available; a Haiku comparison wasn't run |
| Per-org budget cap with abstention | Hard ceiling, atomically reserved per call | Links over the cap stay undecided until the next run | **On**, e.g. 2× the trailing daily p95 |
| Judge only open or closing work items | Not measured | Late links to closed items wait for reopen | **Next.** This is the lever that would cut the 251/1k noisy-stream rate |

**Recommended configuration:** single-source calls, cache on, re-judge on new evidence only, per-org daily cap with abstention, no batching, Jev confined to open or closing work items once implemented, and ZDR confirmed before any customer text is sent.

**How the ledger gets Jev.** `packages/ledger` stays workspace-free, so it has its own thin client (`jev-judge.ts`, Jev-shaped `decide(state, questions)`). That duplicates the HTTP call and price constant in `packages/ai/src/services/jev/jev.ts`. Recommendation: extract the Jev client and price into a small workspace-free package used by both. Until then the duplicated price is a drift risk.

**Privacy.** TypeSafe's docs say inputs aren't used for training but don't give a retention period. ZDR is available on request; the account setting is unverified. Treat ZDR as a prerequisite to sending customer text. All runs here used synthetic fixture text only.

## Scenarios end to end

Measured on the hard set's test split with the fake judge unless stated.

| Scenario | What links, at which tier | What reads and triggers see | What's wrong |
|---|---|---|---|
| **Showcase:** Slack billing thread; video caption "After (PR 6812)", no URL; three asks, one answered "adding", two after the last commit; PR merged, ticket done | Thread → `billing-api` PR 6812 `discusses`, inferred 0.97, decided by the scorer without Jev. Thread → ticket BIL-318 inferred 0.72 (judge). PR → ticket `implements` inferred 0.55 (judge). Decoy `web-app` PR 6812 gets only a 0.5 `mentions` row. Replies join the root by `reply_to` (extracted 0.999). | Option A: PR and ticket are separate trusted items. The thread is a suggestion on both, and merge and close triggers don't see it. Once someone confirms, the thread joins and "were all asks addressed when it merged?" becomes answerable. | Without a confirmation the missed asks are invisible to triggers, by design. The PR ↔ ticket link (0.55) is weak because the PR body never names the ticket. |
| **Long-running item:** several PRs, one ticket | Each PR → ticket by closing word or branch key: extracted, trusted. Closing-word recall 88/88, branch-key precision 70/70. | One work item. Reads list every PR; triggers fire on each merge and on close. | Nothing measured wrong. |
| **Deploy ships many items** | Deploy → each PR `ships`, extracted shared, 18/18 correct | The deploy appears in each item's read as shared context. It never merges items (0 deploys in work items at 100k). | — |
| **Paraphrased Slack thread** (no IDs) | Usually nothing: 1 of 40 suggested | Not visible | **Main recall gap.** Candidate retrieval misses it, so Jev never sees it (matches the lab's finding). Needs embedding or people+time blocking. |
| **Decoy thread about a similarly numbered PR** | Number-only and hedged mentions stay `mentions`. Hedged decoys: 0 trusted, 4 suggested. | Decoys don't enter chains. | 3 trusted leaks: a commit or agent session on a branch name reused by a decoy PR in the same repo. Branch-join precision is 75/79. |
| **Ambiguous identity** (two "Alex Chen"s, an unmapped Slack actor reusing a name, git commits with self-asserted emails) | Auto-joins only on verified email (41/41). Jev proposals go to the admin queue. | Unjoined actors show as their provider identity. | 62% of resolvable actors need an admin, the price of never auto-joining on names. |
| **Agent session opens a PR** | Session → PR from the payload's PR URL: extracted, 16/16 trusted | The session is in the PR's work item and its token cost rolls up. | When the payload lacks the URL, the branch fallback can hit a decoy PR on a reused branch name (1 of the 3 leaks). |

## Measured results

**Per tier, test split** (fake judge, default policy; 95% Wilson CIs):

| Tier / class | Correct / n | Precision | CI |
|---|---|---|---|
| extracted bridge | 974 / 976 | 99.8% | 99.3–99.9% |
| extracted context (`mentions`) | 387 / 422 | 91.7% | 88.7–94.0% |
| extracted shared | 18 / 18 | 100% | 82.4–100% |
| inferred bridge (suggestions) | 202 / 205 | 98.5% | 95.8–99.5% |
| inferred bridge, scorer fitted on dev | 234 / 248 | 94.4% | 90.8–96.6% |
| inferred shared | 15 / 15 | 100% | 79.6–100% |

**Recall by evidence kind** (test split, trusted / suggested): closing word 100% / 100%; thread reply 100% / 100%; session payload 100% / 100%; branch 97.0% / 97.0%; key 23.1% / 71.2%; URL in chat 0% / 92.3% (mentions by rule); caption number 0% / 70.0%; paraphrase 0% / 2.5%; no evidence 0% / 0%.

**Work items** (test split, B-cubed style over subjects): trusted 99.8% precision, 59.2% recall; counting suggestions 99.5% / 87.8%; with the scorer fitted on dev 98.4% / 90.0%.

**Calibration is not solved.** Stacked scores with the fake judge: ECE 0.107 (Brier 0.147) unfitted, and ECE 0.019 (Brier 0.102) after fitting on dev and scoring on test. Those two numbers are not a before and after: they cover different pair sets (592 vs 1,212 pairs, the larger set mostly easy pairs) and both use the fake judge, so they say nothing about calibrating Jev. Real Jev's raw answers on 209 questions: Brier 0.161, ECE 0.080, unfitted.

**Real Jev vs fake** on the same 160 judged test-split sources (the hard ones that reach the judge):

| Judge | Chosen precision | Recall | Answer P / R at 0.5 | at 0.7 | at 0.8 | at 0.9 |
|---|---|---|---|---|---|---|
| Fake | 94.4% (86.4–97.8) | 65.7% | 68.6 / 79.4 | 78.7 / 57.8 | 84.6 / 43.1 | 100 / 33.3 |
| Jev 1.13, single | 86.8% (77.8–92.4) | 70.6% (61.1–78.6) | 69.6 / 92.2 | 71.6 / 71.6 | 76.9 / 49.0 | 88.5 / 22.6 |
| Jev 1.13, batched ×4 | 85.9% (77.3–91.6) | 77.5% (68.4–84.5) | 72.0 / 93.1 | 73.3 / 83.3 | 76.7 / 64.7 | 88.1 / 36.3 |

**Against #1217's baseline** (#1217's 100k fixture, 300 chains; work-item nodes vs chain truth, deploy excluded because it is shared):

| Run | Node precision | Recall | Notes |
|---|---|---|---|
| #1217 traversal over fixture-supplied refs | 99.1% | 100% | Measures traversal, not extraction |
| Linker from raw text and payloads, refs stripped | 100% (99.6–100), 0 false nodes | 39.1% (37.2–41.1) | Misses are commits, Slack messages and replies, check runs, tickets and sessions whose only evidence in this fixture is the ref |
| Linker plus writer refs (text-derived refs dropped) | 98.8% (98.3–99.2), 27 false nodes | 100% | The 27 false nodes are #1217's own asserted-ref decoys; the linker added none |

**Linker cost at 100k** (fake judge, whole fixture in one run): 9.55 s wall, 95 µs per event, 41,955 assertion rows (0.42 per event). Memory: heap grew 363 MB (about 3.7 KB per event), but process memory was about 1.62 GB (about 16 KB per event). Heap growth alone understates the footprint, and neither is a real improvement on the earlier ~12 KB per event. Production must run incrementally from persisted indexes; whole-org in-memory runs don't scale to a 10M-event org.

**Chain reads with linker rows in Postgres** (#1217's 100k fixture loaded with its `schema.sql`; #1217's own chain, around-a-PR and fan-out queries, 50 runs each after a discarded warm-up; `bench:linking:chain`, [result](../../packages/ledger/bench/linking/results/chain-impact-100k.json)). The linker's rows go into #1217's `ledger.refs`: rule-extracted links as `asserted`, which default traversal follows, and `mentions` and `inferred` rows as `derived`, which it skips. That added 7,375 traversed and 9,952 untraversed refs (0.17 per event; 300 already existed as writer refs). #1217's tables have no confidence column and no work-item table, so the 24,328 `part_of` membership rows are not loaded; this measures links on #1217's read path, not the data-model thread's link table. "Removed" reruns the same queries after deleting the rows.

| Read (100k) | Without linker rows p50 / p95 (ms) | With linker rows p50 / p95 (ms) | Removed again p50 / p95 (ms) |
|---|---|---|---|
| Deploy chain, recursive | 3.04 / 3.51 | 3.34 / 3.86 | 3.32 / 3.90 |
| Deploy chain, depth 2 | 2.95 / 3.24 | 3.24 / 3.47 | 3.25 / 3.70 |
| Deploy chain, limit 5 | 2.75 / 3.15 | 3.00 / 3.47 | 3.06 / 3.79 |
| Around a PR | 2.99 / 3.28 | 3.33 / 3.56 | 3.26 / 3.81 |
| Deploy trigger match | 3.65 / 4.01 | 4.07 / 4.29 | 4.05 / 4.25 |
| 551-node fan-out, cap 50 | 3.53 / 3.72 | 3.65 / 3.91 | 3.66 / 4.04 |
| 551-node fan-out, cap 500 | 12.75 / 14.71 | 12.67 / 15.09 | 12.52 / 14.42 |

The linker's rows cost nothing measurable: every "with" figure is within 0.4 ms of the nearer run without them, which is the run-to-run noise here, and the cap-500 fan-out p95 stays close to #1217's 15.34 ms. Both sampled chains return the same 10 nodes with and without the rows. The first, cold pass ran 3–5× slower (cap-500 p95 77 ms in an unwarmed run), which is why the harness discards a warm-up pass. These are warm, single-client local timings, like #1217's.

### Audit findings at 72cfee6: before and after

| Finding | Before (72cfee6) | After (this branch) | Test or probe |
|---|---|---|---|
| B1 roots never registered | 231 of 993 anchors in no work item | 0 of 993 | `audit:linking` |
| B2 version string too long | 0 of 5,125 rows decoded with a judge attached | 0 of 4,508 undecodable; fixed-length version | structural test "rows decode with a live version" |
| H1 deploy `ships` rewritten to `refs` | One deploy merged 3 work items | Shared, never merges; 0 deploys in items at 100k | "a deploy that ships two PRs never merges their work items" |
| H2 standup naming 3 tickets | Merged 3 items | Shared `touches`; extracted shared 18/18, inferred shared 15/15 | `hard-shared.test.ts` |
| H3 hedge cues overfit | 15/15 hedged test decoys trusted | 0 trusted, 4 suggested | `audit:linking` |
| H4 branch joins at confidence 1 | About 50% precise | Branch 75/79 (94.9%), branch key 70/70; per-method measured priors | `audit:linking` |
| H5 work IDs drift, no `merged_into` | 12% of subjects change ID under paging | 0 of 1,096; `merged_into` emitted | `audit:linking` paging probe |
| H6 outage retracts | 77 of 79 inferred retracted, then re-asserted | 943 failed calls: 0 retracted, 0 re-asserted | "never retracts on silence" |
| H7 missed-ask threshold | No threshold separates right from wrong PR | Still open by design; flag only over trusted or confirmed membership | Design rule above |
| M1 mentions trusted | `isTrusted` ignored relation | `mentions` never trusted or bridging | policy |
| M2 calibration not fitted | Unfitted | Still open. A dev fit exists, but its ECE 0.019 and the unfitted 0.107 cover different pair sets with the fake judge; real Jev ECE 0.080 raw | `eval:linking --fit` |
| M4 identity reruns, raw emails | 429 calls paged vs 63 | 124 paged with cache vs 50; booleans, not emails | `audit:linking` |
| M6 budget overshoot | $0.14 spent on a $0.10 cap | Atomic reservation; timeout and 429/529 backoff. No circuit breaker yet | "the budget reserves before each call" |
| M7 memory | ~12 KB/event | Still open: 3.7 KB/event of heap growth, but about 16 KB/event of process memory (1.62 GB at 100k); incremental runs needed | `eval:linking:fixture` |
| Org isolation | Batches mixed orgs; rows lacked org | Never mixed; every row carries `organizationId` | "judge batches never mix organizations" |
| Partial judge answer | Picked the omitted candidate | Missing answers abstain | "a partial judge answer never chooses an unanswered candidate" |
| Human order | Rejection lost in reverse order | Sticky in any order | "a human decision is sticky whatever order the log arrives in" |
| Rejection blocks the pair | Another relation slipped through | Rejection blocks the endpoint pair for every relation, including membership | "work-item membership follows human rejections, not raw proposals"; `rejection.test.ts` covers a `refs` rejection blocking `discusses` and membership |
| Large-margin judging | Judge ran at 0.972 vs 0.086 | Clear wins accepted without Jev (the showcase thread). 114 low-score, large-margin sources still go to Jev by design | `audit:linking` |
| Duplicate Jev client | Second client with its own price | Still duplicated; extraction recommended | Open |

### Audit findings at d683049: before and after

Each regression test reproduces the auditor's exact form and fails on d683049 (4 of 7 tests in `rejection.test.ts` fail there; all pass now).

| Finding | Before (d683049) | After (this branch) | Test |
|---|---|---|---|
| Rejection carried as `tier: rejected, op: retract` (the shape #1219 emits) | Only `op: assert` counted as a rejection; the inferred membership and the work grouping stayed live | Any `rejected` row blocks the pair for every relation and membership, whatever its op | "a rejected discusses / refs with op retract blocks every relation and membership on the pair" |
| Direct `part_of` rejection | The fold hid the row, but `runLinker` still emitted it | `runLinker` never emits a row whose endpoint pair (resolved to subjects, per org) a human rejected | "a direct part_of rejection is not regenerated" |
| Mixed-org prior state | `currentView`, rejection pairs and refuted keys ignored org; a rejection in org A suppressed org B's identical endpoints | Every lookup is keyed by org | "a rejection in one org leaves identical endpoints in another org alone" |

## Jev spend in this work

Recorded spend is 270 calls: 250 in the sample and 20 in an earlier probe, both now committed. The aborted run below is not included.

- **The sample** ([`jev-sample.json`](../../packages/ledger/bench/linking/results/jev-sample.json)): 250 calls, 231,627 input and 11,088 output tokens, $0.009728 (input tokens only; $0.010194 with output at the input rate).
- **The probe** ([`jev-probe.json`](../../packages/ledger/bench/linking/results/jev-probe.json), committed with this revision from the run's saved output): 20 calls that reached Jev, 14,553 input and 904 output tokens, $0.000611 (input tokens only). It reports 57 attempts because its 20-call cap refused the other 37 before dispatch.
- **An earlier, aborted run** exited without writing results and was not metered. Its call count was bounded by its cap, but its spend is unknown, so no total including it is claimed.

No dispatched call failed or was retried; the slowest took 119 ms. All text was synthetic fixture text. The key came from Infisical (`--path=/ai --recursive`) into process env only.

## Risks

- **Recall on paraphrase is near zero.** Without IDs or numbers, threads about the same work aren't retrieved. This is the biggest gap against Charlie's goal.
- **Noisy streams send about 25% of events to Jev.** Fine for cost, but a disclosure and latency load until "judge only open work items" lands.
- **Jev's scores are not probabilities.** Any auto-accept bar must be fitted per model version on real labels, and Jev upgrades will move it.
- **Branch-name reuse** across PRs in one repo produces trusted false joins (3 in 4,158 events).
- **The fixture is synthetic.** It is hand-built to be hard, but real Slack is messier. Online confirm/reject rates are the real measure.
- **A duplicated Jev client** can drift from `packages/ai`.

## Open decisions for Charlie

1. **Confidence policy:** A, B or C (recommended C).
2. **ZDR with TypeSafe:** confirm before any customer text goes to Jev.
3. **Shared Jev package:** extract the client from `packages/ai` (recommended) or keep a thin duplicate.
4. **Paraphrase recall:** fund embedding-based blocking, or accept that implicit, ID-free threads need a human or an agent to link them.
5. **Per-org Jev cap:** default level, and whether hitting it should alert.

## Reproduce

From `packages/ledger`:

- `bun run eval:linking [--fit] [--split dev|test|showcase] [--auto-accept 0.8] [--groups-per-call 4] [--no-judge] [--no-inference]`: hard-set graph metrics (same-work clustering by tier and method, reach, B-cubed work items, identity) and usage. Exact-edge precision, calibration and gate curves come from `eval:linking:accuracy`.
- `bun run audit:linking 400 500`: audit probes (anchors, decode, decoys, outage, paging, drift).
- `LEDGER_SEARCH_KEY=… bun run eval:linking:fixture 100000 [--refs]`: #1217 fixture run, calls per 1k, node precision and recall.
- `infisical run --env=dev --path=/ai --recursive -- bun run eval:jev --groups 160 --max-calls 255 --max-usd 1`: real Jev sample with caps enforced in code; writes per-call tokens, cost and latency to `bench/linking/results/jev-sample.json`.
- `LEDGER_SEARCH_KEY=… bun run bench:linking:chain` on a freshly seeded 100k database: chain, around-a-PR and fan-out p50/p95 without, with and again without the linker's rows in `ledger.refs`; removes the rows it added.
- `bun test`: includes the `runLinker` quality floors, ablations, identity, showcase and every audit regression.

## Research

How existing systems link work artefacts, and what carries over to an append-only ledger in which every link is an assertion with a tier, a confidence, evidence and a linker version. Every URL below was opened while writing this. Pages that only came back as a search extract are marked *(extract)*; nothing here rests on an extract alone.

| System | What it does | What we take | What we leave |
|---|---|---|---|
| Linear | Issue ID in branch, PR title or body; closing, non-closing and relation magic words; `skip ENG-1` opt-out | Link strength depends on how the link was made; a per-link opt-out; machine matches get a weaker relation and are suggested, not applied | Status automation; no confidence model |
| Jira | Key in branch, commit or PR title fills the development panel; Smart Commit author email must match exactly one user | Record which field matched; exact-one email match is a defensible identity rule | Commands executed from commit text |
| GitHub | Closing keywords (default branch only), autolinks, manual connect/disconnect, timeline `cross-referenced` vs `connected` | Mention and link are different strengths; connect and disconnect are separate events with actor and time | Keyword links vanish silently when text is edited |
| Sentry | Release commit ranges; suspect commits from blame on stack frames, newest commit under a year | A bounded, explainable rule with a fallback; intent (commit message) and effect (release) are separate events | Needs stack frames; no stored confidence |
| W3C Trace Context / OpenTelemetry | One parent per span, many links; IDs propagated across hops | Keep one causal parent separate from many "related" links; a propagated ID is a verified link by construction | Machine propagation only; no uncertainty or correction |
| Datadog | `version` and build-time `git.commit.sha` on every span | A build-time stamp makes deploy-to-commit a deterministic join | Detection rules are not documented |
| Zep / Graphiti | Episodes as provenance; bi-temporal edges; LLM invalidation; exact → MinHash → LLM entity dedup | Two time axes; every derived edge points at its episodes; cheap dedup before the LLM | "New information wins" — a later model guess must never retire a human decision |
| Microsoft GraphRAG / LazyGraphRAG | LLM extraction per chunk, Leiden communities; Lazy variant defers LLM use to query time | Deterministic pass at ingest, LLM only where it adds something | Exact-name merge; corpus summaries |
| Glean, Dropbox Dash, Atlassian Teamwork Graph, Notion | Enterprise graphs over connectors; canonical people; Teamwork Graph's canonical vs inferred relationship classes | Canonical person ID; inferred as its own class; precompute relationships off the read path | None publishes link-inference precision or provenance |
| Fellegi–Sunter / Splink | m/u log-odds weights; link / review / non-link; blocking; term-frequency adjustment | Three outcomes; additive explainable weights; block before scoring; down-weight common tokens; beware transitive chaining | Independence assumption; binary same-entity only |
| Zingg | Active learning on small samples, learned blocking | Train from review decisions; only uncertain pairs reach a human | Spark-scale machinery |
| FrugalGPT, LM cascades | Cheap model first, defer on uncertainty | A learned deferral rule decides when to escalate | QA benchmarks, not links |
| LLM entity matching (Peeters & Bizer, ComEM, BatchPrompt) | Zero-shot matching is competitive; "select from candidates" beats pairwise; batching saves calls but shifts answers | Show one source with its blocked candidates plus "none"; pre-filter cheaply; treat batching as a calibration change | Their F1 and dollar numbers are product/bibliographic data |
| Calibration and abstention | Verbalised vs token confidence; Platt/temperature scaling; selective classification | Raw model confidence is a feature, not a probability; calibrate per model version on our own confirm/reject labels; abstaining is a valid output | Trivia and image benchmarks |
| Event sourcing, bitemporal history, Datomic, XTDB | Append corrections; state is a fold; as-of queries; retraction datoms; transaction annotations | Rejection is an appended event; current links are a fold of assertions; "links as of seq N"; annotate each linker run | Reverse-and-replay; in-place "current" rows |
| Kafka log compaction | Keeps at least the latest value per key | Fine for a derived current-links topic | Drops the superseded assertions the ledger exists to keep |

### Explicit link conventions

**Linear.** A PR links to an issue through the issue ID in its branch name, title or description, or through a magic word plus the ID. Closing words (`close`, `fix`, `resolve`, `complete`, `implement` and their forms) apply the merge status when the PR merges; non-closing words (`ref`, `part of`, `contributes to`, `towards`) link without moving the issue, and relation words (`relates to`) only relate. Magic words in PR comments do not link. `Ignore ENG-123` or `skip ENG-123` suppresses a link. Many PRs can link to one issue and the status moves only when the last one reaches the required state. With auto-linking on merge enabled, Linear links high-confidence matches with a contributing relationship and suggests the rest, so a machine match never closes an issue. In Slack, "link existing issue" attaches a message without syncing comments: a link and a state change are separate decisions. ([Linear GitHub docs](https://linear.app/docs/github), [Linear Slack docs](https://linear.app/docs/slack))

*Take:* three strengths of explicit link (closes, part of, related) map to our `fixes`, `refs` and `mentions`; a machine-made link is weaker by construction and is suggested; a per-link opt-out. *Leave:* Linear has no confidence and deliberately ignores comments, where most of our implicit links live.

**Jira.** An issue key (two or more uppercase letters, a hyphen, a number; lowercase does not link) in a branch name, commit message or PR title fills the work item's development panel; a PR also links when its source branch contains the key. Smart Commits (`KEY #comment`, `#time`, `#transition`) only act when the committer's email matches exactly one Jira user with permission. ([Reference issues](https://support.atlassian.com/jira-software-cloud/docs/reference-issues-in-your-development-work/), [Smart Commits](https://support.atlassian.com/jira-software-cloud/docs/process-issues-with-smart-commits/))

*Take:* key-in-branch, key-in-commit and key-in-title are separate evidence channels and we record which field matched; "email matches exactly one user" is the identity rule we apply automatically. *Leave:* commands executed from commit text — the ledger records facts, it does not act on them.

**GitHub.** Closing keywords (`close`, `fix`, `resolve` and their forms, case-insensitive, optional colon) in a PR description only link when the PR targets the default branch; in a commit message they close the issue when the commit reaches the default branch but the PR is not listed as linked. Autolinks cover `#26`, `GH-26`, `owner/repo#26`, issue and PR URLs and commit SHAs. The timeline API separates `cross-referenced` (a mention, with `source` and `actor`) from `connected`/`disconnected` (a link, with `actor` and `commit_id`). ([Linking a PR to an issue](https://docs.github.com/en/issues/tracking-your-work-with-issues/using-issues/linking-a-pull-request-to-an-issue), [Autolinked references](https://docs.github.com/en/get-started/writing-on-github/working-with-advanced-formatting/autolinked-references-and-urls), [Timeline API](https://docs.github.com/en/rest/issues/timeline), [Issue event types](https://docs.github.com/en/rest/using-the-rest-api/issue-event-types))

*Take:* the reference grammar is a ready list of deterministic extractors; a cross-reference is a mention, not a claim, which is exactly why our free-text URLs and keys stay non-bridging `mentions`; connect and disconnect are events with an actor and a time, the shape of our assertion and rejection. *Leave:* a keyword link that disappears when the description is edited — our rejection must be an appended event, not a side effect of an edit.

**Sentry.** `sentry-cli releases set-commits --auto` associates the commits between the previous release's head and the current one (the first release takes the latest 10–20). `Fixes SENTRY-317` in a commit references the issue immediately and resolves it only when a release containing the commit is created. Suspect commits blame each in-app stack frame and pick the most recent commit on that line if it is under a year old, falling back to release commit data; they are missing without frames, mappings, or for issues older than the integration. ([Associate commits](https://docs.sentry.io/product/releases/associate-commits/), [Suspect commits](https://docs.sentry.io/product/issues/suspect-commits/))

*Take:* inference rules should be explicit, bounded in time, carry a fallback and document their limits next to the rule; a deploy `ships` many items without merging them. *Leave:* the rule needs structured stack frames, which Slack threads do not have, and stores no confidence.

### Causal propagation

**W3C Trace Context and OpenTelemetry.** `traceparent` carries a 16-byte trace ID and an 8-byte parent ID that every hop must forward; `tracestate` carries vendor data. A span has at most one parent but any number of links, each pointing at a span context in the same or another trace. Messaging conventions default to links for batch and fan-in because "a span can only have a single parent", and the spec prefers adding links at span creation because head sampling only sees what exists then. Trace context must not carry personal data. ([Trace Context](https://www.w3.org/TR/trace-context/), [OTel overview](https://opentelemetry.io/docs/specs/otel/overview/), [Trace API](https://opentelemetry.io/docs/specs/otel/trace/api/), [Messaging spans](https://opentelemetry.io/docs/specs/semconv/messaging/messaging-spans/), [Baggage](https://www.w3.org/TR/baggage/))

*Take:* the cheapest link is the one nobody has to infer. An agent session that stamps its PR URL, a branch that carries the ticket key and a deploy that carries its SHA give `verified` or `extracted` links for free, so the product should propagate IDs wherever Avazal is the writer. Keep the single causal parent (`reply_to`, `child_of`) separate from many-to-many `discusses` and `ships`. *Leave:* humans in Slack do not forward headers, and OTel has no notion of an uncertain or corrected link.

**Datadog.** Unified service tagging sets `env`, `service` and `version`; Deployment Tracking compares versions by first and last seen. Source Code Integration stamps `git.commit.sha` and `git.repository_url` on every span at build time (OTel: `vcs.ref.head.revision`). Error Tracking's suspect commit is the most recent commit touching a stack-trace line, authored before the first error and within 90 days. ([Deployment tracking](https://docs.datadoghq.com/tracing/services/deployment_tracking/), [Unified service tagging](https://docs.datadoghq.com/getting_started/tagging/unified_service_tagging/), [Suspect commits](https://docs.datadoghq.com/error_tracking/suspect_commits/))

*Take:* a deploy-to-commit link is exact when the SHA travels with the deploy, which is how our `ships` joins work; "most recent candidate inside a window" is a concrete, explainable heuristic. *Leave:* Datadog's own version-to-commit join is not documented.

### Temporal knowledge graphs with provenance

**Zep / Graphiti.** Three layers: raw episodes (non-lossy), entity and fact edges, and communities. Every edge keeps the list of episodes that produced it and two time axes: `valid_at`/`invalid_at` (true in the world) and `created_at`/`expired_at` (when the system learned or retired it). An LLM compares a new edge with related edges and, on a contradiction, sets the old edge's `invalid_at`; old edges stay queryable. Entity resolution runs exact normalised match, then MinHash/LSH on 3-gram shingles (Jaccard ≥ 0.9, with an entropy gate for short names), and only sends the remainder to an LLM. ([Zep paper](https://arxiv.org/html/2501.13956v1), [Graphiti](https://github.com/getzep/graphiti), [edges.py](https://raw.githubusercontent.com/getzep/graphiti/main/graphiti_core/edges.py), [dedup helpers](https://raw.githubusercontent.com/getzep/graphiti/main/graphiti_core/utils/maintenance/dedup_helpers.py))

*Take:* provenance from every derived link back to the events that produced it (our `evidence.eventId` and `evidence.links`); record time separate from world time; exact → cheap fuzzy → model ordering. *Leave:* "the paper says new information is prioritised" is the opposite of what we need: a later model assertion must never outrank a human rejection, so our precedence is tier first, then seq. Graphiti writes the invalidation onto the old edge; we append. The paper reports downstream QA accuracy, not link precision.

**Microsoft GraphRAG and LazyGraphRAG.** GraphRAG splits documents into 1,200-token units, has an LLM extract entities and relationships from every unit, merges same-title entities, runs hierarchical Leiden and writes community reports. LazyGraphRAG replaces LLM extraction with noun-phrase extraction and defers LLM use to query time; Microsoft reports indexing cost equal to vector RAG and 0.1% of full GraphRAG. ([GraphRAG paper](https://arxiv.org/abs/2404.16130), [Default dataflow](https://microsoft.github.io/graphrag/index/default_dataflow/), [LazyGraphRAG](https://www.microsoft.com/en-us/research/blog/lazygraphrag-setting-a-new-standard-for-quality-and-cost/))

*Take:* the cost of an LLM linker is the number of units you send it, so the deterministic pass and blocking must shrink that number before any model call. *Leave:* our events already carry IDs and URLs, so per-chunk extraction is wasted work, and exact-name merging would over-merge (`PR 12` in two repos).

### Enterprise search graphs

**Glean** builds its graph from content, people and activity over 100+ connectors and aligns identities "when connector and directory data support that mapping". ([Knowledge graph](https://docs.glean.com/security/knowledge-graph) *(extract)*, [Connectors](https://docs.glean.com/connectors/connectors-power-glean)) **Dropbox Dash** assigns one canonical person ID across apps; after trying a graph database it found query latency and patterns hard, and now builds relationships asynchronously into "knowledge bundles" fed through the normal index. Its LLM relevance judge initially disagreed with humans 8% of the time. ([Dropbox Dash](https://dropbox.tech/machine-learning/vp-josh-clemm-knowledge-graphs-mcp-and-dspy-dash)) **Atlassian Teamwork Graph** types relationships into canonical (a commit associated with a work item), activity, logical and inferred (derived from patterns or ML); the reference does not specify confidence or provenance for inferred links. ([Relationships](https://developer.atlassian.com/platform/teamwork-graph/relationships/), [What is Teamwork Graph](https://developer.atlassian.com/platform/teamwork-graph/what-is-teamwork-graph/)) **Notion AI connectors** map Linear members to Notion accounts by email and cap backfill at about a year. ([Notion AI connectors](https://www.notion.com/help/notion-ai-connectors))

*Take:* one canonical person ID; inferred as a separate class from canonical, which is our tier; precompute grouping off the read path (Dash) — evidence for a materialised work item; measure the model judge against human labels from day one. *Leave:* none of them publishes how links are inferred, how precise they are, or how they are corrected. Their graphs serve ranking, where a wrong edge costs relevance; ours drives triggers, where a wrong edge fires the wrong automation.

### Entity resolution

**Fellegi–Sunter.** Each comparison contributes log₂(m/u), where m and u are the probabilities of the observation among matches and non-matches; weights add to the prior log-odds and convert to a probability (weight 4 ≈ 0.95, 7 ≈ 0.99). The 1969 rule has three outcomes — link, possible link for clerical review, non-link — with two thresholds set by the tolerated false-link and missed-link rates; the optimal rule minimises the review band at those error rates. ([Splink: Fellegi–Sunter](https://moj-analytical-services.github.io/splink/topic_guides/theory/fellegi_sunter.html), [Record linkage](https://en.wikipedia.org/wiki/Record_linkage))

**Splink.** Blocking rules (OR-ed, strict first) avoid the n(n−1)/2 comparisons — about 500 billion for a million records. λ comes from deterministic rules plus an assumed recall, u from random pairs, m from EM. Term-frequency adjustment weakens matches on common values. Clustering is connected components above a threshold, which chains transitively; a waterfall chart shows each comparison's contribution. ([Blocking rules](https://moj-analytical-services.github.io/splink/topic_guides/blocking/blocking_rules.html), [Term frequency](https://moj-analytical-services.github.io/splink/topic_guides/comparisons/term-frequency.html), [Clustering](https://moj-analytical-services.github.io/splink/api_docs/clustering.html), [Waterfall chart](https://moj-analytical-services.github.io/splink/charts/waterfall_chart.html))

**Zingg** learns a blocking model and a pair model from small actively-labelled samples and reports comparing 0.05–1% of the pair space. ([Zingg](https://github.com/zinggAI/zingg))

*Take:* three outcomes (trusted, suggestion, nothing) with thresholds set from an error budget, not from intuition; block on our exact IDs and on time, people and rare terms before scoring; down-weight common tokens (`main`, `fix`, `billing`); store per-feature weights so a reviewer sees why; and the transitive-chaining warning, which is why inferred links do not merge work items unless the confidence option says so, and why human rejections act as cannot-link constraints. Report pairwise precision for links and B-cubed for work-item grouping ([B-cubed](https://elki-project.github.io/releases/current/doc/elki/evaluation/clustering/BCubed.html) *(extract)*). *Leave:* the independence assumption — "same author", "same day" and "same branch" are correlated, so our scorer is a fitted logistic model, not summed m/u weights.

### LLM linking at scale and cost control

**Cascades.** FrugalGPT matches the best single LLM at up to 98% lower cost by calling cheap models first and escalating on a learned scorer; later work shows learned deferral rules beat naive confidence aggregation. ([FrugalGPT](https://arxiv.org/abs/2305.05176), [LM cascades](https://arxiv.org/abs/2404.10136))

**LLM entity matching.** Peeters & Bizer find zero-shot GPT-4 competitive with fine-tuned matchers on most benchmarks, with no prompt best everywhere and per-prompt cost a small fraction of a cent for small models. *Match, Compare, or Select* shows that giving the model one anchor and its candidate list with a "none" option beats pairwise yes/no (+16% mean F1) at lower cost, and that a cheap filter before a strong selector (ComEM) is cheaper still; it flags position bias and long lists. BatchPrompt packs many questions per call for 9–16% of the calls at similar accuracy, but accuracy degrades with batch length and depends on order. ([Peeters & Bizer](https://arxiv.org/abs/2310.11244), [Match, Compare, or Select](https://arxiv.org/html/2405.16884v3), [BatchPrompt](https://arxiv.org/abs/2309.00384))

**Calibration and abstention.** Verbalised confidence from RLHF models is often better calibrated than token probabilities but still overconfident; white-box methods help only a little and nothing wins consistently; temperature (Platt) scaling is the simple fix; a reject option trades coverage for risk. ([Kadavath](https://arxiv.org/abs/2207.05221), [Xiong](https://arxiv.org/abs/2306.13063), [Tian](https://arxiv.org/abs/2305.14975), [Guo](https://arxiv.org/abs/1706.04599), [Selective classification](https://arxiv.org/abs/1705.08500), [Abstention survey](https://arxiv.org/abs/2407.18418))

*Take:* show Jev one source and its blocked candidates, one question per candidate, with abstention as a first-class answer; never treat Jev's number as a probability until it is calibrated per model version on our own labels; treat batching as a change to the model, with its own calibration, not as a free discount. *Leave:* every number in these papers comes from QA, product or bibliographic data.

### Event sourcing and append-only corrections

**Fowler.** State is derivable from the event log; a rejected event stays in the log, marked so replay skips it; an incorrect one is rejected and replaced. Bitemporal history separates actual time from record time — "we don't change what we thought we knew… we just append the later knowledge we gained" — so you can ask what was believed on a date. ([Event Sourcing](https://martinfowler.com/eaaDev/EventSourcing.html), [Retroactive Event](https://martinfowler.com/eaaDev/RetroactiveEvent.html), [Bitemporal History](https://martinfowler.com/articles/bitemporal-history.html))

**Datomic and XTDB.** A Datomic datom is `[entity, attribute, value, tx, added?]`; a change is a retraction plus an assertion, `as-of` returns the database at a past transaction and `history` includes retractions; transactions are entities you can annotate. XTDB keeps an updatable valid time and an immutable system time. ([Datomic data model](https://docs.datomic.com/whatis/data-model.html), [Datomic filters](https://docs.datomic.com/reference/filters.html), [XTDB time](https://docs.xtdb.com/about/time-in-xtdb.html) *(extract)*)

**Kafka compaction** keeps at least the latest record per key and drops superseded ones. ([Kafka design](https://kafka.apache.org/40/design/design/), [Confluent](https://docs.confluent.io/kafka/design/log_compaction.html))

*Take:* links are assertions and retractions in the org's ledger sequence; the current view is a pure fold of them, so "links as of seq N" is the same fold stopped at N; a confirm or reject is just another assertion with a higher tier; each linker run is annotated with its version. *Leave:* reverse-and-replay — we never need to undo, because the view is recomputed from the log; compaction is fine for a derived current-links topic, never for the log.

### What the research changes

1. Precedence comes from tier, then seq — never recency alone. Graphiti's "new wins" is the failure mode to avoid.
2. Mentions are not links. GitHub, Linear and Jira all separate a cross-reference from a link; our free-text URLs and keys stay `mentions` unless structure or a decision promotes them.
3. Block before any model call, then show the model one source and its candidates with "none" allowed.
4. Three outcomes with error-budget thresholds, a review band, and calibration on our own confirm/reject labels per model version.
5. Transitive clustering amplifies one wrong edge into a wrong work item, so only trusted links merge work items and human rejections are cannot-link constraints.
6. Propagating IDs where Avazal writes (agent sessions, branches, deploys) beats inferring them later.
