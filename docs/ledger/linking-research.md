# Linking any event to its work: research and plan

**Status: proposal for Charlie's approval, with [the link model](link-model.md).** This answers his direction of 2026-12-04: "I think we can just link these with high confidence if jev is confident - need to let jev steer here - we can do a bunch of testing with different scenarios here ... come up with a plan to really do this in detail and make sure that we are able to link all these events", and then: "obviously deterministic links are great but we should really assume this is unlikely at points and focus more on semantics, previous messages and things like this - what's all the information we have here to link different bits". The link model says what is data and what is code. This document lists every signal we hold, says how they combine for an event that names nothing, what the frontier does, and the plan, scenarios, cost and rollout. No Jev call was made for it. Bench results are cited only from committed bench docs (#1271 at `22be883`), and only where the bench marks them as measured or receipt-derived.

## What changes from Charlie's answers

- **Semantics first.** Assume an event names no ID, URL or closing word. The main path is the conversation the event is part of, what it says, who is in it, when it happened, what the people and the channel were working on, and what the link graph already holds. A deterministic cue is one strong feature among these.
- **Jev steers.** A cue such as "Fixes ENG-12", a ticket ID in a branch or "Fixes #12" is evidence handed to the judge, not a rule that decides the link. Where it sat, who wrote it (a person, an agent or the system of record) and which producer delivered it are recorded as features. Jev's calibrated confidence decides whether a link is written and at what confidence.
- **The gate decides what is accepted, and only people bridge.** A scored link is accepted without a person only once its gate unit carries a receipt (decided 2026-12-04: per scored rule and producer, and per chosen relation for the relation Choice). Even then it is written as `auto`: a labelled overlay that reads show and only triggers that opt in (`followAuto`, off by default) follow. It never joins persisted work items; only a person's confirmation does (plan §4.1, §4.4). Before a receipt, a confident Jev link is written as an `inferred` link with its confidence shown, ranked first. [How a rule earns its receipt](#how-a-rule-earns-auto-accept) is below.
- **Owner-recorded links are not text.** When the owner's own record arrives (a writer's ref, a Linear attachment through a preset) it is `asserted` or `verified` evidence. Unique keys the system of record sets (merge sha, deploy sha, Slack thread `ts`) stay trusted. Nothing a person or an agent typed is trusted without a receipt.

## Signal inventory

Everything we hold, or could hold, that says two events are about the same work. "Captured" means the launch design stores it (plan §8 for intake, §11 for GitHub, §9 for identity). "New intake" means it needs a mapping, a scope or a fetch the plan doesn't have yet. "Derived" means the ledger computes it from what it stores.

### Per source

| Source | Signal | Status | How it feeds linking |
|---|---|---|---|
| Slack | Message text, with mentions (`<@U…>`), links and file names | Captured (§8: full text, author, channel, permalink; files as names and links only) | Lexical and embedding retrieval, cue patterns, mentioned people for `people` |
| Slack | Thread: root, replies, position | Captured (`reply_to` as `verified` from `thread_ts`) | The `thread` join (trusted `replies_to`, context, so it never bridges); the `conversation` signal hands the reply the root's and earlier replies' links as candidates, and the judge decides whether it inherits them |
| Slack | Earlier messages in the channel (the burst around a message) | Captured (stored events), derived | The `conversation` signal's burst: consecutive messages in one channel with short gaps and shared people are judged as one conversation |
| Slack | The author's recent messages in any chosen channel | Captured, derived | `history`: what this person's recent messages were linked to |
| Slack | Edits | Captured (`slack.message.edited`, new text kept) | Re-judge on edit (a new version re-derives links, §8); an edit that adds "nvm, wrong PR" is an `against` feature |
| Slack | Deletes | Captured as erasure | Evidence from the deleted text is purged and its links re-derived (§8) |
| Slack | Channel name | Captured (`slack.channel.renamed`; reads show the current name) | Lexical feature ("#checkout") and the `history` signal's unit |
| Slack | Channel topic and purpose | **New intake**: returned by `conversations.list` under `channels:read`, which the app already has, but not stored | Part of the channel's card ("Checkout squad: sessions, carts, payments") |
| Slack | Reactions (👀, ✅, 🐛) | **New intake**: needs `reactions:read` and `reaction_added`, a scope change Slack reviews | Weak features: a ✅ by a PR's author on a bug report |
| Slack | Timestamps | Captured | `time`: minutes since a merge or deploy |
| GitHub | PR title, body, author, state, head and base branch, labels | Captured (phase 4 preset) | Retrieval, cue patterns, `people`, the `branch` key (non-unique, candidate only) |
| GitHub | Reviews and reviewers | Captured (§11; inline review comments ignored) | `people`; review text for retrieval |
| GitHub | Commits and commit messages | Captured (the `commit` role) | `merge-sha` key; messages for retrieval; cue patterns |
| GitHub | Check suites (CI) | Captured (§11) | `time` and `shared-object` (the failing check's name) for a "CI is red" message |
| GitHub | Merge and deploy events | Captured | `time` ("since the last deploy"), `graph` (`ships`), trusted `ships` key |
| GitHub | Diff and changed file paths | **New intake**: the webhook carries counts, not files, and refs never cause a fetch (§8). Needs one bounded API read per PR on open and push, file paths only | `shared-object` (a stack trace or message naming `checkout/session.ts`), the work item's card, Sentry-style suspect matching |
| GitHub | CODEOWNERS | **New intake** (one file read per repo) | `people`: who owns the files a message talks about |
| Linear | Ticket title, description, comments, assignee, state changes, cycle, project, labels, attachments, relations | **New intake: none until the phase 11 preset**, unless a writer sends ticket events. Before that, a Linear key resolves only if a writer has already sent the ticket, so `key` references to Linear stay pending | Retrieval, `people` (assignee), `time` (moved to In Progress), `history` (project), attachments as `owner` links |
| Agent sessions | Session payload, run transcript, the PR it opened | Captured (§11: the harness appends the session as the run, and sends refs as a writer) | The harness's refs are `asserted`; payload fields are `agent` evidence for `judge-run` |
| Writers | Any event and its refs, through the API or MCP `log` | Captured | Refs are `asserted`; text runs through the same signals |

### Across sources

| Signal | Status | How it feeds linking |
|---|---|---|
| People graph: one person across Slack, GitHub and Linear | Captured (§9 identity joins; auto-apply for verified only) | `people` works across tools only where identities are joined. Without the join it is silent, never a guess |
| Who works on what, recently | Derived (work-item membership of each person's recent events) | `people` ranks anchors whose work item the event's people touched in the window |
| The link graph and work items | Derived | `graph`: PRs a deploy shipped, the ticket a PR implements, the work item a candidate is in; work-level links target the work item, so any member found is enough |
| Transitivity | Derived | A message about #884 is about ENG-401's work item without a second judgement; a work-level link is never chained into an exact one |
| Earlier link decisions | Captured (`links.decide`, §4.3) | Labels for calibration and receipts; `history`'s counts; a rejection blocks the pair for every relation |
| Embeddings | Derived, local embedder (no external call, as #1240) | `embedding` retrieval over events and work-item cards |
| Model-written summaries | **New**: a generator model, behind its own §6.6 disclosure | Contextual summaries per event and per work item, indexed for `words` and `meaning` |

## How the signals combine

The shape follows what the research below agrees on: recall is decided at retrieval, so many cheap signals build the shortlist; one small independent question set judges each pair; confidence is calibrated on labels; a strong model sees only the uncertain middle; and people's decisions feed back as labels.

### 1. Link the conversation, not the lone message

A message like "same here" or "that fixed it" has no meaning alone. So the unit judged is the **conversation**: a Slack thread (root plus replies, joined by the trusted `thread` key), or for top-level messages a burst (consecutive messages in one channel, short gaps, overlapping people; the window is data, *illustrative* 15 minutes).

- The `conversation` signal hands each new message the links its conversation already has, with their confidence, as candidates. The judge's `same-conversation` Noul asks whether this message continues the conversation about that candidate, so a reply that changes subject ("unrelated, but #881 broke the copy") gets its own links and doesn't inherit.
- Link jobs are debounced per conversation root, as §5.1 already does per thread root, so a 40-reply thread is judged once per quiet period, with the latest messages on the card.
- Inheritance is a feature, never a rule: a reply's work-level link is written by `judge-about` at its own confidence, and a rejection of the root's link removes the inherited candidate's feature on the next derivation.

This is Cognition's lesson that "actions carry implicit decisions" and the judge needs the earlier decisions, not fragments ([multi-agents][multi-agents]), and Anthropic's compaction and structured notes ([context engineering][context-eng]).

### 2. Cards: a compact description per event and per work item

Every event and every work item gets a **card**, the smallest set of high-signal tokens that describes it ([context engineering][context-eng]):

- **Event card**: title, the first 1,500 tokens of text, author and mentioned people (pseudonymised), channel or repo, time, the conversation's root and last few messages with their current links, and the cues found, each with field, author and producer.
- **Work-item card**: the anchor's title and text, member PR titles, file paths (once captured), people and their roles, current state, the last few messages linked to it, and the channels that usually discuss it.

At launch the cards are extractive: fields concatenated, no model. Later, a one-sentence model-written summary is prepended to each card before indexing, as in Anthropic's contextual retrieval, which cut top-20 retrieval failures from 5.7% to 2.9% with BM25 ([contextual retrieval][contextual]). Greptile shows one illustrative query whose embedding sits closer to a natural-language description of the code than to the code itself ([Greptile][greptile]), which is a reason to test summarising a PR's diff rather than embedding it, not evidence that it helps. Both are new producers behind their own disclosure.

### 3. Hybrid retrieval over the cards

The seven signals in the link model (`thread`, `usual`, `words`, `meaning`, `people`, `recent`, `shipped`) each return a short ranked list of open or recently active anchors, fused by reciprocal rank to the top 5. Lexical and embedding retrieval run over the work-item cards, so a message about "old carts" can find a PR whose card says "persist carts" even though the PR's title doesn't. `usual` captures "which work this channel and this author usually map to", which Glean describes as collaboration and access patterns ([Glean][glean]) and Linear uses as "historical trends" for property suggestions ([Triage Intelligence][linear-ti]). HyDE (a model writes the PR a message would belong to, and that is embedded) is a later fallback for messages whose shortlist is empty.

### 4. The evidence card and the generic judge

Each shortlisted pair is one Jev call with the event card, the candidate's work-item card, the signal ranks and time gaps, and the cues marked with their provenance. The questions are the Noul rows (same subject, same people, close in time, problem or follow-up, shared object, same conversation), the companion Noul and a Choice over the model's relations, in shuffled order ([Noul][noul], [companion Noul][companion]). The answers are stored as evidence, and each rule scores them through its own calibration.

### The evidence card

For Ayush's message in the link model's [worked example](link-model.md#worked-example-a-regression-reported-in-slack), the card for candidate #884 holds, *illustratively*: the message and the two messages before it in #checkout; "no cues"; #884's card (title, "Fixes ENG-401", files `checkout/session.ts` and `carts/load.ts` once captured, author Mia, reviewer Ayush, merged 39 minutes earlier, shipped in D-77 21 minutes earlier with #881); ENG-401's title; and the signal ranks (`recent` 1, `shipped` 1, `meaning` 1, `words` 2, `people` 1, `usual` 1). About 900 tokens (*inferred*).

### 5. A reasoning model only for the middle band

Pairs whose calibrated confidence falls inside a rule's middle band (between `show` and `bar`) can go to a reasoning model that quotes the evidence before its verdict, optionally after a bounded lookup (at most 2 rounds of up to 8 parallel reads: the thread's replies, the PR's files, the ticket, the deploy's PR list). On calendar-scheduling tasks, TypeSafe's cascade raised the share of valid answers from 92.6% to 96.5% by escalating 13.3% of them ([SDE cascade][cascade]), a different task and measure from link precision; Cognition's SWE-grep uses a few rounds of parallel, bounded retrieval calls to keep search fast ([SWE-grep][swe-grep]). This is a new producer behind its own disclosure, and its verdicts are their own rule with their own receipt.

### 6. Learning from decisions

Every confirm and reject is a label for the rule that wrote the link. They feed calibration on the next model version, the `usual` signal's counts, and receipts, but receipts use a separate random weekly sample, because labels people chose to give are biased toward easy links ([#1240][accuracy], Dedupe). Cursor's Bugbot promotes or disables learned rules from reactions and replies ([learned rules][bugbot-learn]), and Devin suggests knowledge from feedback that a person accepts ([Devin Knowledge][devin]). The analogue here, later and untested, is showing the judge a few confirmed links from the same channel as examples on the card; that changes the prompt version, so it is a new producer with its own receipt.

## Research

Every page below was fetched on 2026-12-04, except those marked *search excerpt*, which were read only from search results. Figures are the vendors' own, on their own data, and none is about linking events across tools. #1240's research notes ([linking-accuracy.md][accuracy], Research) were re-checked against the same pages where they overlap.

### TypeSafe (Jev)

| Source | What it says | Published numbers | Lesson for us |
|---|---|---|---|
| [Noul][noul] | One yes/no proposition per Noul, phrased so high means yes; split multi-condition questions and combine in code. 0.7 and 0.3 are "a good starting point", and thresholds should follow the cost of a mistake, not "a handful of test cases" | Examples only | Our decomposed Nouls follow this. Bars come from labels, not from 0.7 |
| [Confidence][confidence] | `confidence` is how concentrated the probabilities are, "different from the probability that the selected answer is correct". Its code example acts on the chosen option's probability. The page doesn't claim the numbers are calibrated: thresholds "depend on your domain and the performance of the model for your use case", so test on your own data | Illustrative values in a code example: below 0.67 to a person, above 0.93 for a high-stakes action | Score the Choice by the chosen relation's probability, not `confidence`. The three paths are our `auto`, `inferred` and nothing |
| [Companion Noul][companion] | A Choice always picks something, so ask a separate "does any option fit?" Noul and use the Choice only when it is a clear yes; don't add an `other` option | Example: Choice 0.96 with companion 0.02 | Our `any-relation` Noul gates the relation Choice |
| [Entity alignment][alignment] | One request per candidate pair: a three-level `Score` routes to leave, curator or assert, and per-field Nouls only support the reviewer | On 450 album pairs: 57 merge recommendations (48 agreed with the catalogue flag, 9 did not), 79 to curators, 314 left (3 known matches among them). Agreement, "not verified accuracy" | The closest published analogue of our task. Even here about 16% of merge recommendations disagreed with the reference, so a review band is normal |
| [SDE cascade][cascade] | A cheap model answers, Jev checks six rules, and any rule above the threshold escalates to a reasoning model | 1,000 NATURAL PLAN calendar-scheduling tasks, scored as the share of answers that match the schema and a valid time: cheap 92.6%; cascade 96.5% at 13.3% escalated, at about 3.1× the cheap path's cost; the page also reports other thresholds. Consistency is not measured | On a task unlike ours, a middle-band cascade raised the share of valid answers at a fraction of the strong model's cost. It says nothing about link precision; we would have to measure that |
| Re-ranking, verification, consistency ([#1240][accuracy] notes, not re-fetched here) | As #1240 recorded them: reranking "cannot recover a passage BM25 did not retrieve"; repeated runs changed some decisions | See #1240 | Recall is decided at the shortlist. Treat repeat variance as something to measure, not a fixed rate |

### Cognition

| Source | What it says | Published numbers | Lesson for us |
|---|---|---|---|
| [SWE-grep][swe-grep] | RL-trained retrieval subagents: up to 8 parallel tool calls per turn, 4 turns. Embedding search can be "inaccurate" for queries that trace across a codebase and can over-weight irrelevant text | Over 2,800 tokens/s (mini) and 650 tokens/s; graded by F-β with β = 0.5, which favours precision. No F1 in the text | A bounded agentic lookup (a few parallel reads, two rounds) is the right size for our hard tail, and retrieval should be scored for precision |
| [Don't build multi-agents][multi-agents] | "Share context, and share full agent traces"; "actions carry implicit decisions"; compress long histories with a model, which "is hard to get right" | None | The judge sees the conversation and its earlier link decisions, not one fragment per call |
| [Devin Knowledge][devin] | Items carry a trigger description and are retrieved when relevant; Devin suggests new knowledge from feedback. Now being migrated to Skills | No accuracy claims | Suggestions learned from feedback still need a person to accept them |

### OpenAI

| Source | What it says | Published numbers | Lesson for us |
|---|---|---|---|
| [Evaluation best practices][oa-evals] | Task-specific sets with typical, edge and adversarial cases labelled by experts; pairwise or pass/fail judging; watch position and verbosity bias; validate a judge against human labels "before optimizing for cost or latency"; run evals on every change | None | Our scenario catalogue and label maps; every model version runs the suite |
| [Graders][oa-graders] | String, similarity, score-model and Python graders. Balance the set or up-weight rare cases so a grader can't win on the common label | None | Grade per scenario, so the common PR→ticket case can't hide failures on ID-free ones |
| [Logprobs][oa-logprobs] | Thresholds on class probability route between auto and review, but "confidence measures certainty in the classification, not whether the classification is correct" | Examples only | Calibrate on labels before any bar |
| [Reasoning best practices][oa-reasoning] | Reasoning models for ambiguous, multistep judgements; planner and doer split; short direct prompts without "think step by step" | Customer reports, such as a judge's F1 rising from 0.12 to 0.74 when moving to o1 | A reasoning model fits the middle band, not the bulk |

### Anthropic

| Source | What it says | Published numbers | Lesson for us |
|---|---|---|---|
| [Contextual retrieval][contextual] | Prepend 50–100 tokens of model-written context to each chunk, then embed and BM25-index it, and optionally rerank | Top-20 retrieval failures 5.7% → 3.7% (contextual embeddings) → 2.9% (plus contextual BM25) → 1.9% (plus reranking); $1.02 per million document tokens, one-time, with caching | Summaries on event and work-item cards are the largest untested lever for ID-free messages, but they send text to a generator |
| [Building effective agents][agents] | Prefer fixed workflows, and add agentic steps only when they measurably help; routing; voting; evaluator loops | None | The pipeline is a fixed workflow. The agentic lookup is one bounded step for the tail |
| [Context engineering][context-eng] | Keep "lightweight identifiers" and load data "at runtime"; compaction of long conversations; structured notes "persisted to memory outside of the context window"; hybrid up-front plus on-demand retrieval; "the smallest possible set of high-signal tokens" | None | Cards built up front, lookups on demand for the middle band, and a conversation's earlier decisions carried as notes |
| [Claude Code memory][cc-memory] | Instruction files load by scope, and auto memory loads an index (first 200 lines or 25 KB) with topic files read on demand. Both are context, not enforcement | None | Org facts (repos, teams, who owns what) can be a small card the judge reads, not prompt code |

### Code and work tools that link things

| Product | What it does with ID-free context | Published numbers | Lesson for us |
|---|---|---|---|
| Linear ([Triage Intelligence][linear-ti], [Similar Issues][linear-similar]) | Suggests related and duplicate issues on "strong semantic similarity", and teams, projects, assignees and labels from "historical trends", with an explanation on hover; each property type can be shown, hidden or auto-applied per team. Similar Issues embeds issue text in pgvector, partitioned per workspace. The pages don't say whether Slack or support conversations are used | No thresholds, confidence or accuracy | Relations are suggestions with a reason; auto-apply is a setting per kind, like our per-rule receipts. "Historical trends" is our `usual` signal |
| Unblocked ([context engine][unblocked]) | Combines "semantic retrieval, structured data, and relationships in its knowledge graph" to go from "ticket to pull request to conversation to code"; weighs conflicting sources by recency and expertise, and reconciles identities so it knows "which activity belongs to which person". The page doesn't say how it links items that name nothing | EnterpriseRAG-Bench 88.5 and code-review bug counts; no linking accuracy | The closest product to our goal. Graph neighbours, identity and retrieval is the shape, and no one publishes a linking number |
| Glean ([search][glean]) | A knowledge graph of "content and interactions": access patterns, sharing frequency, "cross-application references", "team discussions", "user collaboration patterns", @mentions and clicks on results | None | People and collaboration are first-class signals; `people` and `usual` |
| Cursor Bugbot ([building][bugbot-build], [learned rules][bugbot-learn]) | Eight parallel passes over shuffled diffs, majority voting, a validator model, and dedupe against earlier runs; learned rules promoted or disabled from reactions, replies and reviewer comments | Resolution rate 52% → over 70%, then 78.13% on 50,310 public PRs against 63.49% for Greptile and 48.96% for CodeRabbit, all judged by an LLM checking whether each comment was addressed by merge | Cursor describes shuffling plus voting as an early design choice, "a stronger signal that the bug was real", and reports no gain attributable to it alone; the resolution-rate rise covers many changes. Worth testing on our judge, not assuming. The online metric is "did people act on it", which matches our confirm and reject rate |
| Cursor semantic search ([blog][cursor-semsearch]) | An embedding model trained on agent traces, with an LLM ranking what would have helped | QA accuracy +12.5% on average (6.5–23.5%); code retention +2.6% on repositories with 1,000+ files | Train or choose the embedder on our own pairs once labels exist. Cursor's docs URLs now redirect to Grok Build documentation, so only the blog is cited |
| Sentry ([suspect commits][sentry-suspect], [Seer][sentry-seer]) | Suspect commits: map stack-trace files to the repository through code mappings, take in-app frames, and run git blame on the exact line; a commit is suspect if "less than 1 year old", with release commit data as a fallback. Seer reads traces, logs, profiles and code | No accuracy figures | An ID-free bug report links to a change through shared objects (files, endpoints, errors) and recency. That is our `shared-object` Noul, the file-path intake and the `recent` signal |
| Greptile ([semantic search][greptile]) | Describe code in natural language, then embed it, in per-function chunks | One illustrative query: similarity 0.7280 to the code against 0.8152 to its description. Not a benchmark | A reason to try embedding a written summary of a PR's diff on the bench, not evidence that it helps |
| Sourcegraph Cody ([context][cody]) | BM25-style ranking over its code search plus local IDE context. It dropped OpenAI embeddings "for now" because they sent code to a vendor and were costly to maintain at scale | No benchmark | Keep lexical retrieval first-class, and keep embedding local, as #1240 did |
| Graphite ([guide][graphite]) | AI reviewer with retrieval over past PRs; Cursor acquired Graphite in December 2025 *(search excerpt)* | Its own claim: a "sub-3% false-positive rate across tens of thousands of code changes reviewed", with no stated method | Vendor precision claims don't transfer; measure our own |
| Factory ([context window][factory]) | Agents curate context from repository overviews, semantic search, Sentry and org memory rather than loading everything | No accuracy | Cards and on-demand lookups, not everything in the prompt |
| Swimm ([Auto-sync][swimm]) | Auto-sync keeps code-coupled docs in step through Git, with checks run in CI or locally (the page gives no cadence); when it can't sync confidently it leaves "a task for someone on your team" | None | The same act-or-ask split, applied to doc–code links |

### What the research agrees on

1. **Recall is decided at retrieval.** No judge recovers a candidate the shortlist missed (TypeSafe re-ranking, Anthropic, Cursor). Conversation context, hybrid lexical and embedding retrieval, people, history and graph neighbours, and written summaries are the levers.
2. **Context beats the fragment.** The judge should see the conversation and earlier decisions, compacted to high-signal tokens (Cognition, Anthropic).
3. **Small, independent questions beat one big one** (Jev's design, entity alignment's per-field Nouls), and shuffled order is a cheap guard against position bias (#1240's research found Jev favours the first option; Bugbot shuffles and votes as a design choice, with no gain reported for that step alone).
4. **Confidence is not correctness until it is calibrated on labels** (TypeSafe, OpenAI logprobs). TypeSafe, Linear and Swimm each describe some split between acting, suggesting and asking a person; none publishes the precision of its acting band.
5. **A strong model only for the middle band** (TypeSafe cascade, OpenAI planner and doer). On calendar scheduling, escalating 13% raised valid answers by 3.9 points in TypeSafe's cookbook; whether anything like it holds for linking is untested.
6. **Nobody publishes cross-tool linking accuracy.** Linear, Unblocked, Glean, Sentry and Factory all ship suggestions without a number. Our gate and receipts are stricter than the market.

## The plan

### Stages

Every stage reads only link model rows ([link model][link-model]). No stage names a source.

| # | Stage | What it does | Producer | When |
|---|---|---|---|---|
| 0 | Owner-recorded and structural | Writer refs, decisions, and unique keys the system of record sets (merge sha, deploy sha, Slack thread) | Engine | Phase 4b, trusted |
| 1 | Cards | Event, conversation and work-item cards, extractive (no model). Cues are fields on the card with field, author and producer | Engine | Phase 4b |
| 2 | Candidates | The seven signals, fused by reciprocal rank, top 5 per event. Cue targets and branch joins always join the shortlist | Engine, local embedder | Phase 4b |
| 2a | Contextual summaries | One model-written sentence per event and per work item, prepended to the card for `words` and `meaning` | Generator model | Later, behind its own disclosure |
| 2b | HyDE | For an event whose shortlist is empty, a model writes the PR it would belong to, and that text is searched | Generator model | Later, behind its own disclosure |
| 3 | Scorer | Features: signal ranks, cue class and prior, provenance, time gap, shared people, the conversation's links. Writes work-level and exact `inferred` links with confidence | Scorer | Phase 4b |
| 4 | Generic judge | One call per pair over the evidence card: the Noul rows, the companion Noul, and a Choice over the choosable relations in shuffled order, plus a fallback's single Noul while it exists | Jev | Phase 5b, after the privacy gate |
| 5 | Cascade | Pairs in a rule's middle band go to a reasoning model that quotes the evidence before its verdict | Reasoning model | Later, behind its own disclosure |
| 6 | Bounded lookup | For cascade pairs still in the band: at most 2 rounds of up to 8 parallel reads, then a verdict | Reasoning model | Later, same disclosure as 5 |
| 7 | Calibrate and decide | Platt per rule and producer on dev labels. `auto` above the bar once the gate unit has a receipt, an `inferred` link above `show`, otherwise nothing | Engine | Phase 4b (scorer), 5b (judge) |
| 8 | Learn | Confirmations and rejections become labels and `usual` counts. A random weekly sample per rule feeds receipts | People | From launch |

Each of stages 2a, 2b, 5 and 6 is its own producer. It enters as a new scored rule in a new model version, with its own calibration and receipt, and its own disclosure entry and subprocessor listing under plan §6.6, before any real event reaches it.

### How a rule earns auto-accept

A scored rule, including the cue-and-Jev rule `judge-cued`, goes through three steps, all recorded as data:

1. **Scenario suite (bench).** The rule must have no measured failure on any scenario slice with ≥ 200 links, and let no decoy through above its bar. Its Platt calibration is fitted on the dev scenarios and frozen. This is necessary but never sufficient, because synthetic text measures our generator.
2. **Real traffic, written with confidence.** The rule runs without a receipt. Its links are written as `inferred` with their confidence, ranked first, people confirm or reject them, and a random weekly sample of its links above the bar is labelled by an operator.
3. **Receipt.** Once ≥ 200 random real labels above the bar give a lower 95% bound ≥ 0.97 for that gate unit (the rule and producer, and for the relation Choice the chosen relation, at its fixed bar), measured on the population its hash binds (200/200 gives 0.985, 199/200 gives 0.977, 198/200 fails at 0.969), the receipt goes into a new model version and that unit writes `auto`: an overlay that only opted-in triggers follow, never a bridge. The hash covers the whole link model except its `version` and every rule's receipts, plus the candidate stage, so any change, including a competing rule's recalibration or a `show` that moves `spread`, voids every receipt.

Cue rules should get there first (*inferred*). PR→ticket cues are frequent, and on #1240's synthetic confirm split they were 349/349 (closing words) and 182/182 (linking words) correct by endpoint. Whether scenario-suite results alone may count for a receipt is the link model's [open question](link-model.md#open-question-only-charlie-can-answer).

### Scenario catalogue

Each scenario has a dev and a test variant with different wording, at least one decoy, and two success measures: the **work-item** link (is the event attached to the right piece of work) and the **exact** link (the right PR or ticket under the right relation). Most are ID-free on purpose. The bench thread's [catalogue][scenarios] turns these into concrete dev and test cases (R1–R7, C1–C10, S1–S13); its first results are under [Bench results so far](#bench-results-so-far).

| # | Scenario | What happens | Work-item answer | Exact answer | Trap |
|---|---|---|---|---|---|
| 1 | Slack bug after a merge | A person reports a breakage minutes after a PR merged and shipped, with no link | The PR's work item | `follow_up_of` the PR | Another PR in the same deploy |
| 2 | Conversation continuation | Replies in that thread ("same on mobile", "fixed now?") share no words with the PR | The root's work item | None, or `discusses` | A reply that changes subject |
| 3 | Channel usual | A vague message in a channel that mostly discusses one work item | That work item | `discusses` its active PR | A second work item the channel discussed last month |
| 4 | Paraphrase | A thread describes a PR's change in different words, with no ID | The PR's work item | `discusses` the PR | A sibling PR with similar words |
| 5 | People only | A message whose only link is that its author and the PR's reviewer talked about it in another thread | The PR's work item | None | Another PR the same people own |
| 6 | "Fixes ENG-12" without the Linear preset | A PR body names a Linear ticket | The ticket's work item | PR `implements` ENG-12 | "Unlike ENG-12, this…" and a key from another team |
| 7 | Bare "#12" | A message or PR names a number | Only if #12 resolves in the same repo and the judge agrees | `mentions`, plus `implements` if judged | Same number in another repo |
| 8 | Sibling-PR trap | Two PRs in one work item; the message is about one | The shared work item (both count) | Only the right PR | The other PR |
| 9 | Revert | A PR reverts another, or a message says "reverting the redis change" | The original work item | `follow_up_of` the original | The revert's own later fix |
| 10 | Multi-PR deploy | A deploy ships several PRs | None (deploys never cluster) | `ships` each PR | A message about one PR in the deploy |
| 11 | Incident | An alert or incident thread, then a hotfix PR | The hotfix's work item | `follow_up_of` the PR that caused it, if any | The hotfix itself |
| 12 | Duplicate or follow-up ticket | A new ticket repeats or extends an old one | The old ticket's work item | `follow_up_of` the old ticket, or Linear's own `duplicate_of` when recorded | A similar ticket in another project |
| 13 | Ownership swap | "Mia is taking checkout over from Ayush" | The work item being handed over | `discusses` its ticket | Another item Mia owns |
| 14 | Standup or digest | One message names or describes several pieces of work | None (never clusters) | `touches` each | Any single-item link |
| 15 | Agent claim | A session payload names a PR the agent didn't open | None | None | The agent's own real PR |
| 16 | Decoys | Unrelated chatter with shared words, people or times | None | None | Every signal fires |

**Measures per scenario and rule.** Shortlist recall (was the right candidate in the top 5, and which signal found it), work-level precision and recall, exact precision and recall, abstain rate, and decoys let through above each bar. Each is reported per rule, producer and model version, with exact one-sided Clopper–Pearson bounds, as plan §5.3 does. A signal that never contributes a right candidate that the others missed is a candidate for removal.

### Bench results so far

The bench thread's draft [#1271](https://github.com/charlietlamb/avazal/pull/1271) committed its first results at `22be883` ([paired attempt ledger][bench], [scenario catalogue][scenarios]). None are new Jev results: no sanctioned key was available, so no judge arm, calibration or gate ran. Fixtures are synthetic and small.

- **ID-free regressions need semantics and the graph.** On post-deploy regressions with no identifier, hybrid retrieval plus graph neighbours put the exact PR on the shortlist for 3/4 dev and 4/4 test cases, against 2/4 and 0/4 for lexical and people signals alone. Test recall was 1/1 at each of +1h, +8h, +28h and +72h after deploy (*measured retrospectively, shortlist only*). That run gave retrieval the full event history, including events after each report. Replayed with only the events available when the report was written, an offline audit found test recall 3/4, losing the +28h case, so cite 3/4 for live retrieval until the bench reruns as of each report. This supports scenario 1 and the worked example's candidate step; it says nothing yet about the judge.
- **Cues alone fail on ID-free Slack.** On held-out Slack scenarios, the as-of shortlist recovered 15/19 ID-free targets and cues recovered none. Cues recovered all 8 ID-bearing targets with one false pick (*measured, shortlist and cues only*). This is the evidence behind treating cues as one signal, not the main path.
- **Work-item vs exact, from old receipts.** Re-scoring #1240's stored receipts onto work items gives bounds, not point estimates, because the correct-pick identities are missing: two-key work-item precision 96.63–97.44% on the confirm split against 72.70% exact-target, and 90.48–92.67% against 68.75% on the hard split (*receipt-derived*). The work-item lower bounds (95.54–96.60% confirm, 85.51–88.77% hard) all sit below the 0.97 bar, which matches "nothing auto-accepts at launch".

Still unmeasured: the generic Nouls and relation Choice against the per-pair judge, the raw-history judge arm, contextual summaries and HyDE.

### Conversation context on synthetic Slack

Arena L3 on the synthetic dev split: 393 Slack messages across six conversation families (thread spread, subject pivot, multi-day follow-up, ID-free, release, chatter), `jev-1.14.0`, one run per arm, 2026-12-05. It ran on the pre-4b linker, whose judge sees up to 4 candidates in one call, not the pairwise shape of §6.6 ([evidence branch](https://github.com/charlietlamb/avazal/tree/622b62e8e8320ac9dec471616d1d0b7573ffa6c4/packages/ledger/bench/linking/approaches/ctx)). A message counts as right when every link it writes lands in its gold work item and every required gold item is linked; a message with no gold is right only when it writes nothing.

| Arm | Messages right | Gold-linked messages right | False links on chatter |
|---|---|---|---|
| Baseline | 298/393 (75.8%) | 142/224 | 13/169 |
| Conversation on the card and in retrieval | 340/393 (86.5%) | 175/224 | 4/169 |
| Plus replies that follow the thread, plus release contents | 373/393 (94.9%) | 208/224 | 4/169 |

What 4b.2 and 5b take from it:

- **The event card carries the conversation.** The thread before the message, the last 10 messages in its channel and the author's last 3 messages elsewhere, within 14 days. Each is a bounded read per job, which the job handler needs anyway (4b.4).
- **The `words` signal queries with the conversation, not the lone message.** Lexical retrieval over the thread's text, fused with the other lists, is what put the right PR on the shortlist for short replies and ID-free follow-ups. Most of the gain is here and on the card.
- **A reply with no topic of its own is about the thread's latest topic.** "should be soon", "ping me when it lands" or "checking now" are judged as the most recent topic raised earlier in the thread, and a reply that raises its own topic is judged on that topic. This is wording for the `same-conversation` Noul, not a rule.
- **Releases reach their contents through `ships`.** A message linked to a deploy reaches what it shipped through the work deriver, so nothing fans out at link time. A release PR whose body lists PRs gives only cues, which put the listed PRs on the shortlist. Replies in a release thread are labelled as linking to the release, with its contents also accepted (Charlie, 2026-12-05); the announcement must link the contents and may link the release.
- **Did not help:** judging a message's PR and ticket candidates in one call, an instruction to abstain when two candidates fit equally, prose cards instead of field cards (equal), and adding the participants' earlier topics in the channel (+2 messages, within noise). Those earlier topics' ticket keys still missed the judge when the prior score cut them from the top of the shortlist, so a key named earlier in the conversation should stay on the shortlist whatever its score.

Limits: synthetic dev only, one run per arm, and a listwise judge. Strict exact-link scores are near zero because the arms link the ticket alongside the right PR. A separate spike on the arena's L1 dev data ([#1286](https://github.com/charlietlamb/avazal/pull/1286), open) found no context variant worth adopting, so these are hypotheses for 4b.2's design, not evidence for it. Rerun both on 4b.5's eval in the pairwise shape before 5b relies on either.

### Cost model

These are estimates from #1240's measured per-call tokens and TypeSafe's price, not measurements of this shape.

- **Judge.** A link call averaged 723.5 input tokens at `d31a54f` ($0.0000304 at $0.042 per million). With seven Nouls, a Choice and the conversation on the card, assume about 900–1,200 tokens, or about $0.000038–0.00005 per pair, and up to 5 pairs per judged event, so about $0.00019–0.00025 per event (*inferred*).
- **Share judged.** #1217's noisy stream sent 251 judge calls per 1k events with the single-question judge. With one call per pair, debounced per conversation, and judging confined to events whose candidates are open or recently closed work, assume 20–30% of events are judged (*inferred*, to be measured): about $0.04–0.08 per 1k events, or $57–114 an org-month at 50k events a day. That is about 10× the plan's $0.004–0.008 per 1k (§6.3). At 50k events a day with 30% judged it is about $3.75 a day, inside the $10 per org per day safeguard (§11), which caps judging at about 40k–53k judged events a day.
- **Cascade and lookups.** TypeSafe's cascade cost 3.1× the cheap path at 13.3% escalation. Our price depends on the reasoning model chosen and is not estimated here. It is bounded by escalating only the middle band of rules that need it.
- **Contextual summaries.** Anthropic's estimate is $1.02 per million document tokens, one time. At about 300 tokens per event that is about $0.0003 per 1k events (*inferred*), small next to the judge.
- **New intake.** One GitHub API read per PR open or push for file paths, and one `conversations.list` per day for topics: no model cost.

### Rollout

| Step | What ships | Exit evidence |
|---|---|---|
| Now (bench, no production) | The scenario catalogue on the cached corpora, ID-free scenarios included; work-level against exact scoring; the generic shape against the per-pair judge; which signals find which right candidates | Committed bench receipts, cited here |
| Phase 4b | Extractive cards, the seven signals, conversation debounce, scorer rules at both levels, calibration, `inferred` links with confidence. No Jev | §17 T3; shortlist recall per scenario |
| Phase 4b, new intake | PR file paths and channel topics into the cards | Shortlist recall on the shared-object and channel scenarios |
| Phase 5b (after the privacy gate) | The generic judge with fallbacks; Choice answers stored as evidence; calibration report per rule and judge model | Calibration on dev; no scenario with a measured failure |
| After launch | Random weekly labelling per rule; receipts; the first `auto` rules (cue rules expected first) | A receipt per rule; the reject-rate stop (§5.3) |
| Later, one at a time | Contextual summaries, HyDE, the cascade and bounded lookups, each a new producer behind its own disclosure; `judge-relation` replacing the fallbacks; confirmed examples on the card | A bench A/B, then its own receipt |

## Open

- Whether scenario-suite results may count toward a receipt ([link model](link-model.md#open-question-only-charlie-can-answer)).
- Linear tickets before phase 11: until the preset ships, a Linear key resolves only if a writer has sent the ticket, so most Linear cues stay pending. Bringing the preset forward is a scope question for the plan, not for this model.
- The Slack reactions scope, which Slack's review sees.
- Which reasoning model the cascade uses, and its vendor's terms, before §6.6 can list it.
- The judge comparison on the bench (generic shape against per-pair), which needs a sanctioned Jev key.

[link-model]: link-model.md
[bench]: https://github.com/charlietlamb/avazal/blob/22be883cb487ba68e896aaba7ea5c9d5a1534a9c/docs/ledger/linking-accuracy.md#paired-generic-judge-benchmark
[scenarios]: https://github.com/charlietlamb/avazal/blob/22be883cb487ba68e896aaba7ea5c9d5a1534a9c/packages/ledger/bench/linking/scenarios.md
[accuracy]: https://github.com/charlietlamb/avazal/blob/bd60dba0789d042ad350bae2c301d658fad38793/docs/ledger/linking-accuracy.md
[noul]: https://docs.typesafe.ai/primitives/noul
[confidence]: https://docs.typesafe.ai/confidence
[companion]: https://docs.typesafe.ai/patterns/companion-noul
[alignment]: https://docs.typesafe.ai/cookbooks/entity_alignment
[cascade]: https://docs.typesafe.ai/cookbooks/sde_cascade
[swe-grep]: https://cognition.com/blog/swe-grep
[multi-agents]: https://cognition.com/blog/dont-build-multi-agents
[devin]: https://docs.devin.ai/product-guides/knowledge
[oa-evals]: https://developers.openai.com/api/docs/guides/evaluation-best-practices
[oa-graders]: https://developers.openai.com/api/docs/guides/graders
[oa-logprobs]: https://developers.openai.com/cookbook/examples/using_logprobs
[oa-reasoning]: https://developers.openai.com/api/docs/guides/reasoning-best-practices
[contextual]: https://www.anthropic.com/news/contextual-retrieval
[agents]: https://www.anthropic.com/engineering/building-effective-agents
[context-eng]: https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents
[cc-memory]: https://code.claude.com/docs/en/memory
[linear-ti]: https://linear.app/docs/triage-intelligence
[linear-similar]: https://linear.app/now/using-ai-to-detect-similar-issues
[bugbot-build]: https://cursor.com/blog/building-bugbot
[bugbot-learn]: https://cursor.com/blog/bugbot-learning
[cursor-semsearch]: https://cursor.com/blog/semsearch
[sentry-suspect]: https://docs.sentry.io/product/issues/suspect-commits/
[sentry-seer]: https://docs.sentry.io/product/ai-in-sentry/seer/issue-fix/
[greptile]: https://www.greptile.com/blog/semantic-codebase-search
[cody]: https://sourcegraph.com/blog/how-cody-understands-your-codebase
[unblocked]: https://getunblocked.com/context-engine/
[glean]: https://docs.glean.com/administration/search/about
[graphite]: https://graphite.com/guides/top-ai-code-review-platforms-2025
[factory]: https://factory.com/news/context-window-problem
[swimm]: https://swimm.io/blog/how-does-swimm-s-auto-sync-feature-work
