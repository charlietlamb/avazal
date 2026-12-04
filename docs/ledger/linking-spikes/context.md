# Linking spike: context, without relaxing exactness

This benchmark-only spike supports [plan §5.3 and §17 T3](../plan.md). The motivating failure in [the existing accuracy report](../linking-accuracy.md) is that the linker often finds the correct work item but chooses its sibling PR or ticket. We score work-item membership separately from the exact directed relation and target. An explicit cue is a retrieval hint, not a trust gate.

## Design

Each variant uses the same lexical shortlist and Jev decision policy as the plain control except for the context feature being tested. It is not a replacement for the shared arena's production-linker baseline.

| Variant | Change from plain | Main risk |
| --- | --- | --- |
| Conversation | Judge the start of the thread segment plus a short same-channel burst. Check each inherited edge on the focal reply, including the relation, with a second Jev judgment. An explicit subject change starts a new segment; a rejected continuation does not inherit. | An unrelated reply looks like a continuation; errors can propagate to every reply. |
| Extractive event cards | Add bounded verbatim extracts from prior Slack context alongside the original source, for both retrieval and Jev. | Shared vocabulary or a prior link overrides what the focal message actually says. |
| Conversation summary | Use Jev Choice to select one situating quote from those same extracts, or keep the focal alone. Retrieval and the link judge see only that quote plus the focal. | A selection error can hide the decisive cue, and selection adds a judge call when context exists. |
| Rolling thread window | Add up to six recent same-segment thread messages within 45 minutes. Unlike the event card, it omits the channel burst and does not pin an old root. | A key referent may have fallen out of the window. |
| Work-item cards | Rank and judge work-item candidates using member anchor titles, files, participation features and recent confirmed messages. Exact candidates still carry their own anchor evidence. | A strong work-level match hides exact sibling ambiguity. |
| Focused work-item cards | Keep the best anchor as the primary evidence; use sibling titles/files, the author's sibling participation, and prior quotes only as corroboration. Leave the exact shortlist unchanged. | A weak best anchor may hide stronger context in a sibling's description. |
| Author/channel history | Add bounded boosts and separate counts from recent confirmed links by the same author or channel. Apply only at work level. | Stale or dominant work starves new work of candidates; the wrong link reinforces itself. |

Work and exact have separate suggestions. For exact edges, a Noul tests whether the specific target has any supported relation; a Choice chooses the relation. Both probabilities must reach 0.70. Single picks need a 0.10 gap; multiple supported `touches` are allowed for genuinely multi-item sources. The judges can abstain even when retrieval found an explicit ID. These are comparison settings, not calibrated thresholds or permission to accept links.

The thread is keyed by Slack's root timestamp within its channel, not by an inferred text cluster. A burst looks backward, for at most three messages, with shared participants and a 15-minute gap. The unit uses at most four opening messages within 90 seconds of the root or most recent explicit topic boundary. Replay truncates that opening window at the focal message; it never waits for future context. The event-card variant can instead see the root and most recent three prior messages of the same segment. History counts each confirmed source subject once in a 30-day window. The conversation window and history weights are heuristics, not learned or transferred from a paper.

The conversation summary uses model-selected verbatim text, not prose generation. A separate model-written summary would generate only from the same bounded as-of prefix, retain quotes and event IDs, and log generation spend and latency separately from Jev. Jev's documented structured judging primitives are not a text generator.

## Initial L1/dev comparison

The same 93 synthetic dev focals (81 ID-free, 12 ID-bearing) ran through all five modes with Jev 1.14.0 and one `context` cache and cap. No focal failed. No other tier ran. The runner selected L1/dev data only; it did not evaluate or pass sealed confirm labels to the approach. The runner at that revision eagerly imported the frozen baseline *configuration*, not confirm results or raw confirm labels. The L4 audit finding does not apply to this dev corpus; L4 was not run. The adapter now ignores work-item memberships that reference invisible endpoints. This filter changed no memberships for these 93 dev views.

The arena's **work** score projects both explicit work and exact picks onto gold memberships derived from labelled exact edges. It deduplicates by target, not work item, so sibling targets can both count as correct. Treat work precision and calibration as diagnostics, not independent work-item metrics. **Exact** requires the right directed relation and target. ECE is expected calibration error over emitted picks, not over abstentions.

| Variant | Work P/R (%) | Exact P/R (%) | Work / exact ECE | Negative-control abstention |
| --- | ---: | ---: | ---: | ---: |
| plain | 38.46 / 11.36 | 28.57 / 4.17 | 0.4423 / 0.5571 | 92.16% |
| conversation | 42.86 / 13.64 | 37.50 / 6.25 | 0.3914 / 0.4588 | 92.16% |
| event-card | 42.86 / 13.64 | 37.50 / 6.25 | 0.4057 / 0.4725 | 92.16% |
| work-card | 52.94 / 20.45 | 54.55 / 12.50 | 0.5206 / 0.3936 | 92.16% |
| history | 38.46 / 11.36 | 28.57 / 4.17 | 0.4423 / 0.5571 | 92.16% |

| Variant | ID-free work P/R (%) | ID-free exact P/R (%) | ID-bearing work P/R (%) | ID-bearing exact P/R (%) |
| --- | ---: | ---: | ---: | ---: |
| plain | 33.33 / 5.56 | 100.00 / 2.50 | 42.86 / 37.50 | 16.67 / 12.50 |
| conversation | 42.86 / 8.33 | 100.00 / 5.00 | 42.86 / 37.50 | 16.67 / 12.50 |
| event-card | 42.86 / 8.33 | 100.00 / 5.00 | 42.86 / 37.50 | 16.67 / 12.50 |
| work-card | 50.00 / 11.11 | 100.00 / 7.50 | 55.56 / 62.50 | 37.50 / 37.50 |
| history | 33.33 / 5.56 | 100.00 / 2.50 | 42.86 / 37.50 | 16.67 / 12.50 |

All modes abstained on 45/45 ID-free negative controls but only 2/6 ID-bearing controls; explicit cues still attract false links. The apparent 100% ID-free exact precision is only one to three predictions per mode. Conversation and cards supplemented just 3/93 focals, all ID-free; no focal had usable trusted observed-link history. Only one focal had a candidate with multiple work anchors. The work-card result therefore mostly tests a different representation of single anchors and participant signals in the joint Jev request, **not** aggregation of confirmed Slack history. The exact shortlist was unchanged for this ablation, but changing the work context in the same request can also change exact judgments.

## Cost and receipts

The sequence was a cold conversation run, then conversation, plain, event-card, work-card and history on the retained cache. Logical cost prices all Jev calls using their stored costs, including hits; fresh spend is the additional recorded billed cost from the receipt. Latency is runner p95 per focal, with zero reflecting cached replay plus millisecond rounding, not production latency.

| Variant | Calls (hits) | Logical USD | USD / 1k focals | Fresh calls / USD | p95 ms | Cumulative USD |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| conversation | 75 (75) | 0.006077694 | 0.0654 | 0 / 0.000000000 | 0 | 0.006077694 |
| plain | 74 (72) | 0.006019986 | 0.0647 | 2 / 0.000122472 | 0 | 0.006200166 |
| event-card | 74 (73) | 0.006025572 | 0.0648 | 1 / 0.000064596 | 0 | 0.006264762 |
| work-card | 74 (0) | 0.006936174 | 0.0746 | 74 / 0.006936174 | 82 | 0.013200936 |
| history | 74 (74) | 0.006019986 | 0.0647 | 0 / 0.000000000 | 0 | 0.013200936 |

The initial conversation run produced the same scores, with 75 fresh calls, $0.006077694 recorded spend and 99 ms p95. Its receipt digest starts with `2994fbabd866`. Total recorded spend was $0.013200936 across 152 fresh calls against the $1.50 slug cap. The arena's cross-process accounting is not atomic and failed calls may not reach the disk ledger; this is recorded spend for these successful sequential runs, not proof of a globally enforced cap.

The five paired receipts are retained locally alongside their results and shared cache (not committed). Verified result SHA-256 digests:

- plain: `55c9b9b26942851ea057282abc5fb95e736d3dd3bf07d9ed6d51d93cfdebebf9`
- conversation: `211befb27ab939a7b327e0a65fb3a845bb6fb63b6c3a1e2980232be4fe058ced`
- event-card: `2d9521d236742dd453878dd65ca3ba9855b5dffb1e7dc6dc8711f701a9f3511a`
- work-card: `afb685026a0ce98270977f2558afb7770e44b620efbcc5f953eac8328e9e7b4a`
- history: `191197dad292f705b71e144fc517bdd0760df7f97333f1982b25dc4b36646a9e`

When the shared arena is available, replay from `packages/ledger` without a key using the retained cache: `bun run arena --approach context --tier L1 --split dev --context-mode <variant>`. Use a separate results directory per mode when retaining results; the original runner overwrites the result for the same slug/tier/split/mode. Dry runs validate plumbing only.

## Three fresh L1/dev repeats

All eight variants ran three times on the same 93 dev focals, using one spend ledger and distinct local cache keys per variant and repeat. All 24 runs completed with zero failed focals and zero local cache hits; each result matched its receipt SHA-256. The tables show the mean ± sample standard deviation across the three per-run scores, in percentage points for precision, recall and negative-control abstention. This captures run-to-run judgment variability on fixed examples, not sampling uncertainty or independent held-out evidence. The initial run above is not included in these means.

| Variant | Work P / R (%) | Exact P / R (%) | Work / exact ECE | Negative abstention (%) |
| --- | --- | --- | --- | --- |
| plain | 44.43 ± 1.99 / 15.15 ± 1.31 | 40.28 ± 8.67 / 6.94 ± 1.20 | 0.3704 ± 0.0209 / 0.5128 ± 0.0556 | 91.51 ± 1.13 |
| conversation | 50.85 ± 3.62 / 18.94 ± 2.62 | 50.00 ± 5.56 / 9.72 ± 1.21 | 0.3693 ± 0.0290 / 0.4884 ± 0.0853 | 92.16 ± 0.00 |
| event-card | 47.62 ± 5.30 / 15.91 ± 2.27 | 47.62 ± 6.92 / 8.33 ± 2.09 | 0.4046 ± 0.0260 / 0.4936 ± 0.0418 | 92.16 ± 0.00 |
| conversation-summary | 48.89 ± 1.92 / 17.42 ± 1.31 | 49.63 ± 8.98 / 9.72 ± 2.41 | 0.3449 ± 0.0242 / 0.4659 ± 0.0913 | 92.16 ± 0.00 |
| rolling-window | 47.78 ± 1.92 / 16.67 ± 1.31 | 46.29 ± 3.21 / 9.03 ± 1.21 | 0.3793 ± 0.0225 / 0.4482 ± 0.0787 | 92.16 ± 0.00 |
| work-card | 53.61 ± 3.99 / 21.21 ± 3.47 | 49.77 ± 4.20 / 11.81 ± 2.40 | 0.4116 ± 0.0692 / 0.4530 ± 0.0719 | 92.16 ± 0.00 |
| focused-work-card | 42.96 ± 4.16 / 14.39 ± 2.63 | 42.43 ± 2.25 / 7.64 ± 1.20 | 0.3972 ± 0.0457 / 0.5123 ± 0.0921 | 91.51 ± 1.13 |
| history | 42.31 ± 6.66 / 13.63 ± 3.94 | 48.57 ± 9.90 / 8.33 ± 3.61 | 0.4514 ± 0.0337 / 0.5609 ± 0.0781 | 92.16 ± 0.00 |

| Variant | ID-free work P / R (%) | ID-free exact P / R (%) | ID-bearing work P / R (%) | ID-bearing exact P / R (%) |
| --- | --- | --- | --- | --- |
| plain | 45.83 ± 7.22 / 10.18 ± 1.61 | 72.22 ± 25.46 / 4.17 ± 1.44 | 42.06 ± 8.36 / 37.50 ± 12.50 | 27.30 ± 6.76 / 20.83 ± 7.22 |
| conversation | 51.85 ± 3.21 / 12.04 ± 1.61 | 100.00 ± 0.00 / 5.83 ± 2.89 | 49.47 ± 6.37 / 50.00 ± 12.50 | 33.13 ± 4.47 / 29.17 ± 7.22 |
| event-card | 50.00 ± 7.14 / 10.18 ± 1.61 | 100.00 ± 0.00 / 5.00 ± 0.00 | 44.44 ± 9.62 / 41.67 ± 14.43 | 30.48 ± 11.55 / 25.00 ± 12.50 |
| conversation-summary | 50.00 ± 0.00 / 11.11 ± 0.00 | 100.00 ± 0.00 / 6.67 ± 1.44 | 47.62 ± 4.12 / 45.83 ± 7.22 | 29.37 ± 13.11 / 25.00 ± 12.50 |
| rolling-window | 50.00 ± 0.00 / 11.11 ± 0.00 | 100.00 ± 0.00 / 7.50 ± 0.00 | 45.24 ± 4.12 / 41.67 ± 7.22 | 20.64 ± 6.87 / 16.67 ± 7.22 |
| work-card | 53.71 ± 3.21 / 12.96 ± 1.61 | 83.33 ± 14.43 / 7.50 ± 0.00 | 53.33 ± 5.77 / 58.33 ± 14.43 | 33.86 ± 9.16 / 33.33 ± 14.43 |
| focused-work-card | 45.77 ± 3.75 / 10.18 ± 1.61 | 91.67 ± 14.43 / 6.67 ± 1.44 | 39.68 ± 5.50 / 33.33 ± 7.22 | 17.78 ± 1.92 / 12.50 ± 0.00 |
| history | 42.06 ± 8.36 / 8.33 ± 2.78 | 100.00 ± 0.00 / 5.00 ± 2.50 | 42.06 ± 8.36 / 37.50 ± 12.50 | 32.06 ± 11.48 / 25.00 ± 12.50 |

| Variant | Fresh calls | Fresh USD | USD / 1k focals | p95 ms (range) |
| --- | ---: | ---: | ---: | ---: |
| plain | 222 | 0.018059958 | 0.0647 | 80–95 |
| conversation | 225 | 0.018233082 | 0.0654 | 76–110 |
| event-card | 222 | 0.018076716 | 0.0648 | 76–84 |
| conversation-summary | 231 | 0.018245304 | 0.0654 | 82–110 |
| rolling-window | 222 | 0.018071046 | 0.0648 | 82–84 |
| work-card | 222 | 0.020808522 | 0.0746 | 90–101 |
| focused-work-card | 222 | 0.019742814 | 0.0708 | 86–90 |
| history | 222 | 0.018059958 | 0.0647 | 77–90 |

The repeats recorded $0.149297400 across 1,788 fresh calls, bringing the slug to $0.162498336 of $1.50 with the initial runs included. Each variant stayed under $0.30 across all three repeats. These are local arena receipts, not the provider's aggregate dashboard spend.

Plain and history submitted the same evidence in L1 and incurred identical costs and call counts; their score spread is a no-treatment control for judge variability. Aggregate cards had the best work and exact recall in the repeats, with 5, 5 and 7 exact hits out of 48 versus plain's 3, 3 and 4. Focused cards did not reproduce that gain. The conversation unit and quote selector tied on mean exact recall, but chose only a few links and added calls. With context available for only three focals, the overall differences between conversation variants cannot establish which context policy is better.

L2/dev and L3/dev were unavailable at the measured arena revision: the runner reported “has no fixtures yet; available: L1, L4” for both. No L4 or confirm evaluation ran. Reserve the rest of the cap for a split-isolated, conversation-rich L2/L3 dev replay with dated observations and substantial multi-anchor coverage. Do not treat repeated L1 requests as a substitute for that dataset.

## Verdict

Do not adopt any variant on this evidence. Retest aggregate work cards first: their recall lead survived repeat runs, but L1 mostly tested a different representation of single anchors, not aggregation of siblings and confirmed conversations. Include rolling and extractive event context as simpler conversation comparisons; neither model-selected quotes nor unit propagation justified the additional call here. Retest with separately scored explicit work and exact picks, and report the eligible-subset result, especially ID-free replies where context actually changes the input. Leave author/channel history off until a dated observed-link stream makes it measurable. The model-written summary was not tested.

Nothing auto-accepts at launch. Any later auto-accept rule requires a lower one-sided 95% Clopper–Pearson bound of at least 0.97 on at least 200 held-out labels. These dev runs provide no gate evidence.

## Research and what transfers

- **Anthropic, [Introducing Contextual Retrieval](https://www.anthropic.com/news/contextual-retrieval) (2024), read.** The method *generates* a short explanation using the whole document and prepends it to chunks before embedding and BM25. Its retrieval gains do not transfer directly to link accuracy or extractive cards. The transferable idea is supplying otherwise missing referents at retrieval time; the ledger prefix replaces the full document because later turns cannot be used.
- **Walden Yan, Cognition, [Don't Build Multi-Agents](https://cognition.com/blog/dont-build-multi-agents) (2025), and [Multi-Agents: What's Actually Working](https://cognition.com/blog/multi-agents-working) (2026), read.** Share the evidence and preserve decisions when compacting a long trace; do not assume independent write actions agree. That favors a single context builder and bounded provenance over separate free-form judges. These are architecture recommendations, not accuracy evidence for ledger links.
- **TypeSafe, [Noul](https://docs.typesafe.ai/primitives/noul.md), [Choice](https://docs.typesafe.ai/primitives/choice.md), [Companion Noul](https://docs.typesafe.ai/patterns/companion-noul.md), and [Confidence](https://docs.typesafe.ai/confidence.md), read.** A Choice has a best option even when every option is wrong. Use the companion proposition as a separate check; use the selected option's probability rather than the concentration summary. Neither is a measured precision guarantee.
- **Slack, [conversations.replies](https://docs.slack.dev/reference/methods/conversations.replies/), read.** Conversation identity and the thread root timestamp give structural evidence; reply membership is not a semantic guarantee. **Kummerfeld et al., [A Large-Scale Corpus for Conversation Disentanglement](https://aclanthology.org/P19-1374/), ACL 2019, read the official abstract (not methods).** Manually adjudicated reply graphs expose missing and extraneous messages in older chat datasets. This motivates testing interruptions and subject changes, not trusting channel adjacency or assuming the paper validates our timing.
- **Joko and Hasibi, [Personal Entity, Concept, and Named Entity Linking in Conversations](https://arxiv.org/html/2206.07836v3), CIKM 2022, read.** Conversational entity linking uses coreference to resolve personal mentions. Ledger work items are not Wikipedia entities, but short utterances have the same missing-referent problem. This motivates testing ID-free replies separately and retaining the focal utterance verbatim.
- **Arvind Jain, Glean, [Context is the next data platform](https://www.glean.com/blog/context-data-platform) (2026), read.** Relationships between people, tools and activities help frame context. The product report is not a replicable precision benchmark for a directed exact edge.
- **Dennis Pilarinos, Unblocked, [Inside the Unblocked context engine](https://getunblocked.com/blog/inside-the-unblocked-context-engine/) (2026), read.** Its retrieval scopes by cross-source evidence and weights recency and expertise in context, while keeping sources traceable. Author and channel history are priors, not proof of membership.
- **Linear, [Slack Sync](https://linear.app/changelog/2023-07-06-slack-sync) (2023), read.** A user explicitly establishes the Slack/issue mapping before replies sync. This is a useful distinction between direct human evidence and merely seeing an issue ID in a thread.
