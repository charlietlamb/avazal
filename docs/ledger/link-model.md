# Ledger link model: relations, evidence and trust as data

**Status: proposal for Charlie's approval.** This answers his review of the linking-accuracy hand-back ([#1240][accuracy]): "for another use case will we hard code a var? Don't think so maybe we should think about a flexible solution." It replaces that hand-back's recommendations (a), (b) and (c) with one general mechanism, and the matching edits to [plan.md](plan.md) §0, §4.1, §5, §6, §13, §16, §17 and §18 are in the same PR. Charlie decided three of its questions on 2026-12-04: one shared model for now; the auto-accept gate is per scored rule and producer, split by chosen relation for the relation Choice; and Jev steers, so text cues are evidence for the judge rather than rules that decide a link ("link these with high confidence if jev is confident"). He then asked for the design to be semantics-first: "assume this is unlikely at points and focus more on semantics, previous messages and things like this". This document says what is data and what is code, and how trust is earned. [Linking any event to its work](linking-research.md) holds the signal inventory, the research, the pipeline, the scenario catalogue, the cost model and the rollout. One question is still open ([Open question](#open-question-only-charlie-can-answer)). Every number below is measured by a command under [Reproduce](#reproduce) or cited from #1240's committed receipts, unless marked *inferred* or *illustrative*. No Jev call was made for this work.

## Recommendation

**The code knows one link shape and one pipeline. What the relations are, which signals find candidates, which question the judge is asked and how far each rule is trusted all live in one versioned data file, the link model.** Adding a source or a use case means adding rows to it, never a code path.

- **Semantics first.** Most events carry no ID, URL or closing word. Every event without an owner-recorded non-context link gets a shortlist from generic signals: its conversation (the thread, the messages around it, what earlier messages were linked to), lexical and embedding retrieval, time, shared people, the link graph, and where it usually goes (its channel's and author's confirmed links). A deterministic cue such as "Fixes ENG-12" is one strong signal among them, never the main path.
- **Jev steers.** Every shortlisted pair is asked one judge shape, whatever the roles. Its calibrated confidence decides whether a link is written and at what confidence. A cue, where it sat, who wrote it and which producer delivered it are features on the evidence card, not a trust gate.
- **Two levels.** Each judged pair can give a work-level link ("which piece of work is this about") and an exact link ("which PR or ticket, under which relation"). They are separate rules with separate calibration and receipts, because #1240's thread→PR picks were 95.1% precise at work-item level and 46.1% on the exact edge.
- **A link** is `(from, to, rel, evidence[], confidence, tier)`, the row `link_log` already stores: `method` names the rule, and `evidence` holds receipts (event, field, span, provenance, Noul answers).
- **Evidence has one of six kinds**: `asserted`, `structure`, `reference`, `similarity`, `judgement` or `decision`. Each evidence item records its **provenance**: producer, field, author (`owner`, `human` or `agent`), whether it came signed through a preset, and whether the target is in the producer's own namespace.
- **Relations are rows** with a behaviour (`cluster`, `shared` or `context`), an inverse, aliases and a description. A relation the model doesn't name is stored as sent and never bridges, as today.
- **Trust is computed when the model loads, never set by hand.** `asserted` and `decision` evidence are trusted as today. A `structure` rule is trusted only when its join key is unique and its value is set by the system of record (`author: owner`). A scored rule writes `auto` only when it carries a gate receipt that the loader re-verifies. Everything else, every text cue included, is evidence for the scorer and the judge. "No auto-accept at launch" is the seed's default, because no scored rule carries a receipt.

So "Fixes ENG-12" in a PR body writes a context `mentions` link at once, and puts ENG-12 at the top of the PR's shortlist with the cue, its field and its provenance as features. Jev (or, before phase 5b, the scorer) judges it under the `judge-cued` rule, and the link is written as an `inferred` `implements` with its calibrated confidence. When that rule earns its receipt, cue links above its bar write `auto`. "Fixes #12" into a GitHub issue in the PR's repository, a bare "#12", a Slack thread naming a PR's URL, and a Slack message that names nothing all go through the same path with different features. None of them is a special case.

The hand-back's (b) is rejected on evidence. The adversarial hard set has 157 thread→PR URL references in its test split, and only 126 of them are labelled links (80.3%). That is under 200, so it is too little support for a gate verdict, but its upper 95% bound is 0.853, so the rule can't reach 0.97 there. As a trusted, clustering `refs` link, the other 31 would have merged unrelated work.

## What the evidence shows

Deterministic stages only (no scorer, judge or embedder), held-out `test` split, from [`evidence-tally.ts`][tally]. "Labelled" means the corpus labels a link between the same two subjects, under any relation. The bound is the exact one-sided 95% Clopper–Pearson bound.

| Rule (today's method) | From → to | Confirm split (synthetic) | Hard set (adversarial) | Reading |
|---|---|---|---|---|
| Closing words | PR → ticket | 349/349, bound 0.991 | 88/88 (173/173 with dev) | Pass on confirm; hard has too little support |
| Linear linking words ("ref", "part of") | PR → ticket | 182/182, bound 0.984 | none present | Too little support (< 200) |
| Ticket key in branch name | PR → ticket | 387/551. **All 164 misses point at tickets that never exist** (`SCAN-2`, `IN-2`, `LABEL-2`) | 34/34 | 387/387 once a key must resolve to a ticket the corpus has. The second half of the rule, that the ticket existed when the PR was written, is untested |
| Ticket key in PR title | PR → ticket | none present | 16/16 test, 34/34 with dev | Too little support |
| Ticket key elsewhere in PR text, no cue | PR → ticket | 257/257, bound 0.988 | none present | Pass on confirm by endpoint |
| Ticket URL in PR text | PR → ticket | 164/164, bound 0.982 | 30/30 | Too little support |
| Session payload PR URL | session → PR | 164/164, labelled `discusses` | 7/7 test (12/12 with dev), labelled `implements` | The two corpora disagree on the relation |
| Commit on PR branch | commit → PR | 5,740/5,740, labelled `implements` | 31/33 | Plan §5.1 already keeps this as a suggestion (reused branches) |
| Deploy sha | deploy → PR | 427/427, labelled `touches` | none of 18 labelled | Correct pairs under another name |
| PR URL in a thread | thread → PR | 129/129 | **126/157 (80.3%)** | Not safe to bridge without review |
| PR number in a thread | thread → PR | 327/457 (71.6%) | 20/40 | Not safe to bridge without review |
| Ticket key in a thread | thread → ticket | 880/976 pairs, of which 521 are labelled `touches` | 40/121 | Not safe to bridge without review |

Four findings follow from it.

1. **The 37.6% PR→ticket recall gap was naming, not accuracy.** In #1240's confirm receipt, 1,687 of 2,044 labelled PR→ticket edges have the right endpoints: 769 from chosen suggestions, 349 as `fixes` and 569 as `refs` (387 from branch keys and 182 from linking words). With one vocabulary, edge recall is **estimated** at 82.5%, against 37.6% today. The estimate canonicalises #1240's emitted edges by endpoint; it is not a run of the proposed model, and it counts every tier, suggestions included. The hand-back's (a) renames only `fixes`, which gives an estimated 54.7% (1,118 of 2,044) on the same basis.
2. **A relation is a function of the evidence and both roles, not of a keyword.** Linear's "ref ENG-1" in a PR links the PR to the issue without closing it ([Linear][linear-gh]), so it means `implements`. GitHub's "stacked on #12" between two PRs points at separate work, which is how the Avazal corpus labels it, so it means `refs`. The same cue means different things for different role pairs, which is why the judge, not the cue, picks the relation.
3. **Corpus labels are conventions too.** The two corpora name the same evidence differently: session→PR is `discusses` in one and `implements` in the other, deploy→PR is `touches` against the linker's `ships`, and commit→PR is `implements` against the linker's `child_of`. Exact-edge scoring then measures which convention won ([Evaluation](#evaluation)).
4. **The cue rows measure our generator, not the world.** The synthetic generator writes these cues on purpose, so a 100% there measures whether the resolver finds the right target. Real traffic is mostly identifier-free: in #1240's lab the paraphrased thread reached a candidate list in 1 of 40 cases. That is why the design is semantics-first and cues are features.

## The model

### Shapes (Effect Schema)

The sketch builds on `packages/ledger/src/schema` on main (`Rel`, `LinkMethod`, `Text`, `LinkTier`), with types derived from the schemas. `clopperPearsonLower` is the eval's bound function.

```ts
export const Behaviour = Schema.Literal("cluster", "shared", "context");
export const EvidenceKind = Schema.Literal("asserted", "structure", "reference", "similarity", "judgement", "decision");
export const RuleStatus = Schema.Literal("candidate", "context");
export const Author = Schema.Literal("owner", "human", "agent");
export const Level = Schema.Literal("work", "exact");
export const Question = Schema.Literal("relation", "choice", "any");
export const Names = Schema.Literal("none", "one", "many");
export const Spread = Schema.Literal("one", "many");
export const SignalKind = Schema.Literal(
	"conversation",
	"lexical",
	"embedding",
	"time",
	"people",
	"graph",
	"history"
);

const Name = Text(40).pipe(Schema.pattern(/^[a-z][a-z0-9_-]*$/));
const NameList = Schema.Array(Name).pipe(Schema.maxItems(20));
const Probability = Schema.Number.pipe(Schema.between(0, 1));
const scored = new Set<string>(["similarity", "judgement"]);

export const Provenance = Schema.Struct({
	producer: Name,
	field: Text(80),
	author: Author,
	signed: Schema.Boolean,
	owns: Schema.Boolean,
});

export const GateReceipt = Schema.Struct({
	rule: LinkMethod,
	relation: Schema.optional(Rel),
	populationHash: Text(64),
	modelVersion: Text(40),
	producer: Text(80),
	split: Text(80),
	sample: Schema.Literal("random-real"),
	n: Schema.Int.pipe(Schema.greaterThanOrEqualTo(200)),
	correct: Schema.Int.pipe(Schema.nonNegative()),
	lower: Probability,
	bar: Probability,
	run: Text(80),
	resultHash: Text(64),
	at: Schema.DateTimeUtc,
}).pipe(
	Schema.filter(
		(receipt) =>
			(receipt.correct <= receipt.n &&
				Math.abs(receipt.lower - clopperPearsonLower(receipt.correct, receipt.n)) < 1e-9 &&
				receipt.lower >= 0.97) ||
			"A receipt's bound is recomputed from its counts and must pass the gate"
	)
);

export const Relation = Schema.Struct({
	name: Rel,
	behaviour: Behaviour,
	inverse: Rel,
	aliases: Schema.Array(Rel).pipe(Schema.maxItems(10)),
	inverseAliases: Schema.Array(Rel).pipe(Schema.maxItems(10)),
	description: Text(300),
	choosable: Schema.Boolean,
});

export const Field = Schema.Struct({ path: Text(80), author: Author });

export const Role = Schema.Struct({
	name: Name,
	subject: Text(200),
	anchor: Schema.Boolean,
	fields: Schema.Array(Field).pipe(Schema.maxItems(30)),
});

export const Signal = Schema.Struct({
	name: Name,
	kind: SignalKind,
	hours: Schema.Int.pipe(Schema.between(1, 2160)),
	via: Schema.optional(Schema.Array(Rel).pipe(Schema.maxItems(10))),
	limit: Schema.Int.pipe(Schema.between(1, 20)),
});

export const Noul = Schema.Struct({ name: Name, question: Text(200), companion: Schema.Boolean });

export const Calibration = Schema.Struct({
	method: Schema.Literal("platt"),
	a: Schema.Number,
	b: Schema.Number,
	producer: Text(80),
	split: Text(80),
	n: Schema.Int.pipe(Schema.positive()),
});

export const Pattern = Schema.Struct({
	name: Name,
	regex: Text(500),
	subject: Text(200),
	scope: Schema.Literal("exact", "keyspace", "repo"),
});

export const JoinKey = Schema.Struct({
	name: Name,
	owner: Name,
	claim: NameList,
	match: NameList,
	from: NameList,
	unique: Schema.Boolean,
	same: NameList,
	live: Schema.Boolean,
});

export const Cue = Schema.Struct({ name: Name, words: Schema.Array(Text(40)).pipe(Schema.maxItems(50)) });

export const Rule = Schema.Struct({
	method: LinkMethod,
	kind: EvidenceKind,
	cue: Schema.optional(Name),
	key: Schema.optional(NameList),
	fields: Schema.optional(NameList),
	given: Schema.optional(NameList),
	names: Schema.optional(Schema.Array(Names)),
	spread: Schema.optional(Schema.Array(Spread)),
	from: Schema.optional(NameList),
	to: Schema.optional(NameList),
	rel: Schema.optional(Rel),
	level: Schema.optional(Level),
	question: Schema.optional(Question),
	status: RuleStatus,
	prior: Schema.optional(Probability),
	show: Schema.optional(Probability),
	bar: Schema.optional(Probability),
	bars: Schema.optional(Schema.Record({ key: Rel, value: Probability })),
	calibration: Schema.optional(Calibration),
	receipts: Schema.optional(Schema.Array(GateReceipt).pipe(Schema.maxItems(20))),
}).pipe(
	Schema.filter((rule) => {
		const choice = rule.question === "choice";
		if (choice && (rule.rel !== undefined || rule.bar !== undefined)) {
			return "A choice rule takes its relation from the judge's answer and a fixed bar per relation from `bars`";
		}
		if (!choice && rule.bars !== undefined) {
			return "Only a choice rule has a bar per relation";
		}
		if (scored.has(rule.kind) && (rule.spread ?? []).length === 0) {
			return "A scored rule names the spread it matches";
		}
		if (choice && rule.spread?.includes("many")) {
			return "A choice rule matches only `spread: one`, because it can choose a clustering relation";
		}
		const receipts = rule.receipts ?? [];
		const own = receipts.every((receipt) => {
			const bar = choice && receipt.relation !== undefined ? rule.bars?.[receipt.relation] : rule.bar;
			return (
				receipt.rule === rule.method &&
				(receipt.relation !== undefined) === choice &&
				bar !== undefined &&
				receipt.bar === bar &&
				rule.calibration?.producer === receipt.producer
			);
		});
		const units = new Set(receipts.map((receipt) => receipt.relation ?? ""));
		return (
			receipts.length === 0 ||
			(scored.has(rule.kind) && own && units.size === receipts.length) ||
			"Only a scored rule carries receipts: its own, one per gate unit, at that unit's fixed bar"
		);
	})
);

const known = (names: ReadonlyArray<string> | undefined, set: ReadonlySet<string>) =>
	(names ?? []).every((name) => set.has(name));

export class LinkModel extends Schema.Class<LinkModel>("LinkModel")(
	Schema.Struct({
		version: Text(40),
		relations: Schema.Array(Relation),
		roles: Schema.Array(Role),
		patterns: Schema.Array(Pattern),
		keys: Schema.Array(JoinKey),
		cues: Schema.Array(Cue),
		signals: Schema.Array(Signal),
		nouls: Schema.Array(Noul),
		rules: Schema.Array(Rule),
	}).pipe(
		Schema.filter((model) => {
			const roles = new Set(["any", "anchor", ...model.roles.map((role) => role.name)]);
			const rels = new Set(model.relations.map((relation) => relation.name));
			const keys = new Set(model.keys.map((key) => key.name));
			const evidence = new Set([...model.cues, ...model.patterns].map((row) => row.name));
			const rulesOk = model.rules.every(
				(rule) =>
					known(rule.from, roles) &&
					known(rule.to, roles) &&
					known(rule.key, keys) &&
					known(rule.given, evidence) &&
					known(rule.cue === undefined ? [] : [rule.cue], evidence) &&
					(rule.rel === undefined || rels.has(rule.rel))
			);
			const keysOk = model.keys.every((key) => roles.has(key.owner) && known(key.from, roles));
			const signalsOk = model.signals.every((signal) => known(signal.via, rels));
			const shared = new Set(
				model.relations.filter((relation) => relation.behaviour === "shared").map((relation) => relation.name)
			);
			const spreadOk = model.rules.every(
				(rule) => !rule.spread?.includes("many") || (rule.rel !== undefined && shared.has(rule.rel))
			);
			if (!spreadOk) {
				return "Only a rule with a fixed `shared` relation may match `spread: many`, so a multi-work event never clusters";
			}
			return (rulesOk && keysOk && signalsOk) || "Every rule, key and signal names rows that exist";
		})
	)
) {}

export const trusted = (model: LinkModel, rule: typeof Rule.Type, chosen?: typeof Rel.Type): boolean => {
	if (rule.kind === "asserted" || rule.kind === "decision") {
		return true;
	}
	if (rule.kind === "structure") {
		const keys = model.keys.filter((key) => rule.key?.includes(key.name));
		const owners = new Map(model.roles.map((role) => [role.name, role.fields]));
		return (
			keys.length > 0 &&
			keys.every(
				(key) =>
					key.unique &&
					key.claim.every((path) => owners.get(key.owner)?.some((f) => f.path === path && f.author === "owner"))
			)
		);
	}
	const unit = rule.question === "choice" ? chosen : undefined;
	return scored.has(rule.kind) && (rule.receipts ?? []).some((receipt) => receipt.relation === unit);
};
```

`LinkModel` is decoded once by a `LinkModelLive` layer from one file in `packages/ledger`. Its `version` becomes part of `linker_version`, so changing a row is a new version that re-derives machine rows by key, exactly as a new `LinkPolicy` version does today (§5.3). A rule without `rel` keeps the relation its evidence carries; only `asserted` and `decision` evidence carry one.

**There is no `trusted` status to set.** A rule's `status` is `candidate` or `context`. Whether it is trusted is the `trusted` function above, computed from the rule and the model's own rows when the model loads, and it can't be written into the file. That closes the review finding that trust was a hand-set column.

**Provenance and authorship.** Each role row lists its fields and who writes them. `owner` means the system of record sets the value itself: GitHub's merge commit sha, head ref and deploy sha, Slack's `ts` and `thread_ts`, a Linear attachment. `human` means a person typed it: a PR title or body, a commit message, a Slack message. `agent` means an agent wrote it: any field of an event whose actor is an agent or bot account (identity marks them, §9), and every field of the `session` role. Every piece of evidence records its provenance, and the scorer and the judge read it as features: a closing word a person wrote into a signed GitHub payload, naming an issue in the PR's own repository on the default branch, is a much stronger feature than the same words in an agent's message. Authorship never makes a text cue trusted. It decides only:

- which join keys can be trusted (a unique key whose claim fields are all `owner`);
- what the judge sees: an agent-written field is marked as such on the evidence card, so "the agent said it opened #884" is weighed as a claim;
- the gate population: rules that take agent-written evidence (`judge-run`) are their own rules with their own receipts.

The run harness (§11) is a writer, so the PR it opened arrives as a writer ref, `asserted` and trusted as asserted, as every writer's is. A PR URL that only appears in an agent-written payload field is a cue for `judge-run`, which is what the review's "session-payload trusts an agent-written PR URL" finding asked for.

**Gate receipts.** A receipt counts only when every check below passes. When the model loads, `LinkModelLive` refuses the file if any check fails:

- It names this rule's `method`.
- Its `populationHash` equals the loader's hash of everything that can change which links this unit admits: every row of the model except its `version` and every rule's `receipts`, plus the candidate stage (every signal row, the fusion and the shortlist cap of 5). That covers the rule's own fields, `show`, `bar` or `bars` and `calibration` among them; the rows it reads; the rules ahead of it that take pairs first; the fallback rules it competes with on calibrated confidence (step 8), wherever they sit in the order; and the work-level and touches rules whose `show` and calibration decide `spread`. The hash is deliberately the whole model: no change, including another rule's recalibration, can alter which links a unit admits while its receipt stays valid, and every unit re-earns its receipt on the new population.
- **Gate units.** A rule with a fixed relation has one gate unit and one fixed `bar`. A Choice rule (`question: "choice"`) routes each link by the relation Jev chose, and relations behave differently, so each chosen relation is its own gate unit: the rule fixes a bar per relation in `bars` (the §5.3 bar for that relation's behaviour), and each unit needs its own receipt, labelled only on links where that relation was chosen. Context relations get no bar, so a Choice that picks `refs` or `mentions` is written as `inferred` and never `auto`. A unit without a receipt stays `inferred` even when another unit of the same rule has one.
- Its `producer` is the producer the rule runs as, and the one its calibration was fitted for: the scorer version, or for `judgement` the judge model id and prompt version (the prompt version covers the Noul and relation rows the question reads). A receipt from another producer doesn't count.
- Its `modelVersion` is an earlier version of this model in which the rule had the same population hash and no receipt for that unit.
- Its `sample` is `random-real`: `n` is at least 200 links drawn at random from real traffic whose calibrated confidence was above `bar`, labelled by people, on a `split` not used to fit the calibration or choose the bar. Synthetic sets can block a rule but never pass one.
- A `work` rule's links are counted correct when the target is in the labelled work item; an `exact` rule's only when its directed, canonical `(from, rel, to)` edge is labelled.
- `lower` equals the exact one-sided 95% Clopper–Pearson bound recomputed from `correct` and `n` (schema check), and it is at least 0.97. With 200 labels, 200/200 gives 0.985 and 199/200 gives 0.977, which pass; 198/200 gives 0.969, which fails.
- Its `run` and `resultHash` appear in the eval's invocation log, which the loader reads.

### What the code does, once

1. **Resolve.** Run every pattern over the fields of `data`, title and text. Then apply the pattern's scope. `exact` is a full identity such as a URL. `keyspace` is a key such as `ENG-42`: it resolves only if a subject with that key space has already been seen in the org, and that subject existed when the source was written; until then the reference stays pending, under invariant 4. `repo` is a bare number, which resolves only inside the source's own repository.
2. **Join.** For each `JoinKey`, an event in the `owner` role claims the value of its `claim` fields. An event in one of the `from` roles whose `match` field carries the same value joins that owner, if every `same` attribute (such as `repo` or `channel`) is equal, and, when `live` is set, the owner was open at the joining event's time. Two owners with one value of a `unique` key is a data error, logged and never joined. This is how §5.1's "within one repo" and "the PR open on that branch at commit time" are data, not code.
3. **Classify.** Roles come from the role rows by subject pattern. The cue is the named cue class whose words come just before the match, and an `against` cue (such as "unrelated" or "wrong link") is checked first. `names` counts the distinct anchors the event references: `none`, `one` or `many`.
4. **Match.** The first deterministic rule whose kind, cue, key, field, roles and `names` match gives the relation and the status. Relation aliases and inverse aliases canonicalise the result, so a writer's `fixes`, or a Linear `implemented_by` from the ticket's side, is stored as `implements` in the canonical direction.
5. **Tier.**

   | Evidence kind | Trusted (computed) | `candidate` | `context` |
   |---|---|---|---|
   | `asserted` | `verified` from a signed provider payload through a preset (§4.1), else `asserted` | — | — |
   | `structure` | `extracted` | No row of its own: the target joins the shortlist with the rule's prior as a feature | — |
   | `reference` | never | — | `extracted` with a context relation, and the target joins the shortlist with the cue as a feature |
   | `similarity`, `judgement` | `auto` (the overlay, §4.4), at or above `bar` | `inferred` at or above `show`, otherwise nothing | — |
   | `decision` | `confirmed` or `rejected` | — | — |

   Behaviour comes from the relation, so the bridge rule in §4.1 is unchanged: a bridge is a non-context relation at a bridging tier.
6. **Candidates.** Every event without an owner-recorded link to work (no `asserted`, `verified`, `confirmed` or trusted `extracted` link out of it under a non-context relation) gets a shortlist built only from the `signals` rows. Conversation structure is not a link to work: a Slack reply's `replies_to` its root is trusted and `verified` or `extracted`, but it is a `context` relation, so the reply is still judged on its own, and a reply that changes subject joins nothing through its thread. Each signal returns at most its `limit` anchors (subjects whose role has `anchor: true`) that are open, or had a lifecycle event (opened, merged, deployed, closed) within its `hours`:
   - `conversation` walks the event's own conversation along `via` (`replies_to`): the thread root and earlier replies, and for a channel message the burst it belongs to (the same channel, under 15 minutes between messages, *illustrative*). It returns what those messages are already linked to, at any tier, with that link's confidence as a feature. This is how "same here, still broken" gets the link its thread already has as a candidate; whether it inherits it is the judge's call, through the `same-subject` and `same-conversation` Nouls, so "different issue: exporting is what fails" does not;
   - `lexical` ranks by BM25 over title, text and each anchor's summary (later, [research](linking-research.md#how-the-signals-combine));
   - `embedding` ranks by cosine similarity with a local embedder (no external call, as in #1240);
   - `people` keeps anchors that share a person with the event or its conversation (author, mentioned, reviewer, assignee, participant), through identity joins that §9 allows;
   - `time` keeps anchors with a lifecycle event shortly before this one;
   - `graph` walks `via` relations from anchors already found and from recent events of any role, such as the PRs a recent deploy `ships`;
   - `history` keeps anchors whose work item already holds confirmed links from the same channel or the same author in the window, ranked by count. This is "which work this channel usually maps to".

   Cue targets and the targets of `candidate` structure rules always join the shortlist. The lists are fused by reciprocal rank, and the top 5 reach the scorer and judge (§5.1's cap). No signal names a source, a role or a relation in code: the `via` relations and windows are data.
7. **One question for every pair.** Each shortlisted pair is one judge call with the same shape, whatever the roles, over one evidence card (event, conversation, candidate, its work item, cues with provenance, signal ranks; [research](linking-research.md#the-evidence-card)):
   - the `nouls` rows, asked independently: same subject, same people, close in time, reports a problem caused by or follows up on the candidate, names a shared object, and continues a conversation already about it;
   - the companion Noul, "does any relation below hold?";
   - a Choice over the `choosable` relation rows, each shown with its `description`, in a shuffled order because Jev favours the first option.

   While a role pair still has a single-relation fallback rule (`question: "relation"`), that rule's one Noul ("does A have relation R to B?", R and its description from the row) is asked in the same call.
8. **Two levels.** Scored rules write at most one link per level for each pair, the first matching rule at that level:
   - **Work level** (`level: "work"`, relation `about`): "which piece of work is this event about". The link targets the anchor that names the candidate's work item (§4.4), and its score is the highest companion-Noul answer among the shortlisted candidates in that work item. It is graded at work-item level, so picking another PR in the right work item is right. It runs only when one work item is in play (`spread: one`, below).
   - **Exact level** (`level: "exact"`): "which PR or ticket, under which relation". A fallback rule writes its own relation, scored by its Noul. When several fallback rules match the same pair, such as `judge-follow-up` and `judge-discusses` for a message and a PR, each asks its Noul in the same call and the one with the highest calibrated confidence writes; each keeps its own calibration and receipt. Once the relation Choice rule (`question: "choice"`) is first in order for that pair, it writes the chosen relation, scored as the companion answer times the Choice's probability for that relation. It is graded on the exact edge.

   **Spread** is computed once per event from the companion-Noul answers, before any scored rule writes: `many` when the event names many anchors, or when its shortlisted candidates at or above the work-level `show` fall in more than one work item, such as an ID-free standup ("finished the importer, now on retries and the billing copy"); otherwise `one`. The two branches are exclusive, and the loader enforces it by behaviour, not by name: only a rule with a fixed relation whose row is `shared` may match `many`, and the relation Choice matches only `one`, because it can choose a clustering relation. In the seed the touches rules match only `many`, the `ships` rules match both, because a deploy legitimately ships several work items, and every other scored rule, the work-level rules and the other fallbacks included, matches only `one`. So a message or session with `spread: many` gets shared `touches` to each work item and nothing else from the scored rules: no `about`, no `discusses` or other cluster relation from a fallback or a Choice, and fallback arbitration never weighs `touches` against `discusses` (§4.4).

   Under #1240's frozen configuration and pairwise judge, thread→PR picks were 95.1% precise when graded at work-item level and 46.1% when graded on the exact edge ([#1240][accuracy], scorer correction). That is why the two levels are separate rules with separate gates, and why exact picks show as lower-confidence suggestions under the work-level link. Those figures come from a different question shape; the generic shape has not been measured.
9. **Confidence.** Every scored link carries its rule's raw score passed through that rule's Platt `calibration`, fitted per rule and producer on dev labels. A link at or above the rule's `show` (seed 0.5) is written as `inferred` and shown as a link with its confidence and evidence, work level first; below it nothing is written. A link with no fitted calibration is shown ranked by raw score and labelled uncalibrated. A link is `auto` at or above its gate unit's bar only when that unit carries a valid receipt.
10. **Producers and gate units (decided by Charlie, 2026-12-04).** The gate unit is the scored rule and its producer, split by chosen relation for the relation Choice rule ([Gate units](#shapes-effect-schema)). Each scored rule has exactly one kind and one producer: `similarity` rules run as the scorer and `judgement` rules as the judge. A link Jev judged is `judgement` evidence, even though the scorer shortlisted it and cues fed it features. Features never change the gate unit. The Noul answers are stored in the link's evidence and are features the scorer may later fit weights on, which is a new population hash.

None of these steps names a source, a keyword or a relation.

### Seed for launch

These rows replace `relation.ts`'s map and the linker spike's `mention-patterns.ts`, `subject-kind.ts`, `policy.ts` priors, `extract.ts` envelope map and `resolve.ts` relation switch.

**Relations**

| Name | Behaviour | Inverse | Aliases | Inverse aliases | Choosable | Meaning |
|---|---|---|---|---|---|---|
| `implements` | cluster | `implemented_by` | `fixes`, `closes`, `resolves` | `implemented_by` | yes | A does the work B asks for |
| `child_of` | cluster | `parent_of` | `reviews`, `checks` | `parent_of`, `merged_as` | no | A is part of B: a review, check or commit |
| `discusses` | cluster | `discussed_in` | — | `discussed_in` | yes | A is a conversation about exactly B's work |
| `about` | cluster | `subject_of` | — | `subject_of` | no | A concerns the piece of work whose work item B names; written only by work-level rules |
| `follow_up_of` | shared | `followed_up_by` | `regression_of`, `caused_by`, `reverts` | `followed_up_by` | yes | A reports a problem B caused, reverts B, or is follow-up work on B after B merged or shipped |
| `ships` | shared | `shipped_by` | `deploys`, `contains` | `shipped_by` | yes | A delivers B |
| `touches` | shared | `touched_by` | — | `touched_by` | yes | A covers B among several, such as a standup or digest |
| `refs` | context | `referenced_by` | `references`, `relates_to` | `referenced_by` | yes | A points at related but separate work |
| `mentions` | context | `mentioned_by` | — | `mentioned_by` | no | A names B and claims nothing |
| `replies_to` | context | `replied_by` | `reply_to`, `in_reply_to` | `replied_by` | no | A sits in B's conversation; says nothing about which work A is about |

An alias keeps the direction: a writer's `reply_to` from a reply to its parent is stored as `replies_to` from the reply. An inverse alias flips it: `merged_as` from a PR to its merge commit is stored as `child_of` from the commit to the PR. `replies_to` is conversation structure, not membership: it is `context` so that a reply that changes subject never joins its root's work item by structure alone, and every reply is judged (step 6). `part_of`, `merged_into` and `same_person` stay ledger-owned, and writers can't send them. `follow_up_of` is `shared` so that a regression report joins the PR's work item as a shared member without merging the report's own work into it. It is a data row added for Charlie's Slack case, and it is how any later relation gets added.

**Roles**, each with its fields and their authors (abbreviated).

| Role | Subject | Anchor | `owner` fields | `human` or `agent` fields |
|---|---|---|---|---|
| `change` | `github:*/pull/*` | yes | `data.headRef`, `data.base`, `data.mergeCommitSha`, `data.repo`, `data.state` | title, text, `data.labels` (author by actor) |
| `ticket` | `linear:*`, `github:*/issues/*` | yes | `data.key`, `data.state`, `data.assignee` | title, text |
| `commit` | `github:*/commit/*` | no | `data.sha`, `data.repo`, `data.branch` | title, text |
| `release` | `github:*/deployments/*` | no | `data.sha`, `data.repo`, `data.environment` | — |
| `message` | `slack:*`, `gmail:*` | no | `data.ts`, `data.threadTs`, `data.channel` | text (author by actor) |
| `session` | `agent:*` | no | — | every field (`agent`) |

**Patterns.** `url` (GitHub pull, issue and commit URLs and Linear issue URLs, `exact`), `repo-ref` (`owner/repo#N`, `exact`), `key` (ticket keys, `keyspace`), and `number` (`#N` and "PR N", `repo`).

**Join keys.**

| Name | Owner · claim | Match · from | Unique | Same | Live |
|---|---|---|---|---|---|
| `commit-sha` | `commit` · `data.sha` | `data.sha` · `release` | yes | `repo` | no |
| `merge-sha` | `change` · `data.mergeCommitSha` | `data.sha` · `commit`, `release` | yes | `repo` | no |
| `thread` | `message` · `data.ts` | `data.threadTs` · `message` | yes | `channel` | no |
| `branch` | `change` · `data.headRef` | `data.branch` · `commit`, `session` | no | `repo` | yes |

**Producers.** `github` and `slack` are the phase 4 presets, which verify the provider's signature at the door. `agent` is Avazal's own run harness (§11).

**Cues.** `closing` is GitHub's nine closing words plus Linear's closing words ([GitHub][gh-close], [Linear][linear-gh]). `linking` is Linear's non-closing words. `against` holds the hedge phrases the linker uses today. All three are features to fit on labels, as §5.3 already says, not rules that decide.

**Signals** (step 6). The windows are starting points to measure, not fitted values.

| Name | Kind | Window | Via | Limit |
|---|---|---|---|---|
| `thread` | `conversation` | 14 days | `replies_to` | 10 |
| `words` | `lexical` | 30 days | — | 10 |
| `meaning` | `embedding` | 30 days | — | 10 |
| `people` | `people` | 14 days | — | 10 |
| `recent` | `time` | 48 hours | — | 10 |
| `shipped` | `graph` | 48 hours | `ships`, `child_of`, `implements` | 10 |
| `usual` | `history` | 30 days | `about`, `discusses` | 5 |

**Nouls** (step 7). Each is one condition, worded so that yes is high, as Jev's docs advise ([Noul][noul]).

| Name | Question | Companion |
|---|---|---|
| `same-subject` | Are A and B about the same feature, bug or change? | no |
| `same-people` | Do A and B involve the same people? | no |
| `close-in-time` | Did A happen while B was active or soon after B merged, shipped or closed? | no |
| `problem-or-follow-up` | Does A report a problem caused by B, or follow-up work on B? | no |
| `shared-object` | Do A and B name the same file, endpoint, error, customer or ticket? | no |
| `same-conversation` | Does A continue a conversation that is already about B? | no |
| `any-relation` | Does any of the listed relations hold from A to B? | yes |

**Rules**, in order. Deterministic rules match first, first match wins. Scored rules match per level, first match at each level wins, except that fallback judge rules matching the same pair compete on calibrated confidence (step 8). Deterministic rules carry today's priors as `prior` (closing word 0.99, title key 0.98, URL 0.97, branch key 0.97, bare key 0.95), which the scorer reads as a feature. Every scored rule names its spread (step 8): `many` for the two touches rules, both for the two `ships` rules, because a deploy legitimately ships several work items, and `one` for the rest. The loader allows `many` only on a rule whose fixed relation is `shared`, so on a multi-work event no rule that can cluster runs. Scored rules carry `show` 0.5 and the §5.3 bars as `bar`; the Choice rule carries a fixed bar per choosable relation in `bars` (0.97 for cluster relations, 0.95 for shared, none for context), and each is its own gate unit. "Trusted" is what the `trusted` function computes for the seed.

| Method | Kind and condition | From → to | Rel | Status | Trusted | Why |
|---|---|---|---|---|---|---|
| `writer` | `asserted` | any | as sent | — | yes | The writer says so; `verified` only from a signed provider payload through a preset |
| `decision` | `decision` | any | as decided | — | yes | A person decided (§4.3) |
| `against` | `reference`, cue `against` | any | `mentions` | context | no | Hedged or negated; also a feature |
| `merged-as` | `structure`, key `merge-sha` | commit → change | `child_of` | candidate | yes | Unique key set by GitHub |
| `ships` | `structure`, key `commit-sha` or `merge-sha` | release → change, commit | `ships` | candidate | yes | Unique key in the deploy payload. 427/427 |
| `thread` | `structure`, key `thread` | message → message | `replies_to` | candidate | yes | Unique key set by Slack; places the reply in its conversation, never bridges |
| `branch` | `structure`, key `branch` | commit, session → change | `child_of` | candidate | no | Branch names get reused (§5.1); a shortlist entry for `score-about` |
| `cross-ref` | `reference` | change → change | `refs` | context | no | Separate work, as in the Avazal history |
| `reference` | `reference` | any | `mentions` | context | no | Naming is not a claim; the target joins the shortlist with the cue |
| `score-run` | `similarity`, exact, given `url`, `number`, spread `one` | session → change | `implements` | candidate, bar 0.97 | no | Agent-written PR URL; its own receipt |
| `judge-run` | `judgement`, exact, `relation`, given `url`, `number`, spread `one` | session → change | `implements` | candidate, bar 0.97 | no | As above, judged |
| `score-cued` | `similarity`, exact, given `closing`, `linking`, `key`, `url`, spread `one` | change, commit, session → ticket | `implements` | candidate, bar 0.97 | no | A cue is the strongest feature; cued pairs are their own population |
| `judge-cued` | `judgement`, exact, `relation`, same given, spread `one` | change, commit, session → ticket | `implements` | candidate, bar 0.97 | no | Jev weighs the cue with everything else; its own receipt |
| `score-touches` | `similarity`, exact, spread `many` | message, session → anchor | `touches` | candidate, bar 0.95 | no | A standup or digest, with or without IDs; never clusters |
| `judge-touches` | `judgement`, exact, `relation`, spread `many` | message, session → anchor | `touches` | candidate, bar 0.95 | no | As above, judged |
| `score-about` | `similarity`, work, names `none`, `one`, spread `one` | message, session, commit → anchor | `about` | candidate, bar 0.97 | no | Which work item; its own receipt |
| `judge-about` | `judgement`, work, `any`, names `none`, `one`, spread `one` | message, session, commit → anchor | `about` | candidate, bar 0.97 | no | Which work item, from the companion Noul |
| `judge-follow-up` | `judgement`, exact, `relation`, spread `one` | message, change, ticket → change | `follow_up_of` | candidate, bar 0.95 | no | Fallback for regressions and follow-ups until `judge-relation` is measured; competes with `judge-discusses` on a message → PR pair. Judge only: the scorer has no feature that separates a regression report from discussion |
| `score-discusses` | `similarity`, exact, spread `one` | message → change, ticket | `discusses` | candidate, bar 0.97 | no | Scorer |
| `judge-discusses` | `judgement`, exact, `relation`, spread `one` | message → change, ticket | `discusses` | candidate, bar 0.97 | no | Fallback until `judge-relation` is measured |
| `score-implements` | `similarity`, exact, spread `one` | change, session → ticket | `implements` | candidate, bar 0.97 | no | Uncued pairs |
| `judge-implements` | `judgement`, exact, `relation`, spread `one` | change, session → ticket | `implements` | candidate, bar 0.97 | no | Fallback until `judge-relation` is measured |
| `score-ships` | `similarity`, exact, spread `one` or `many` | release → change | `ships` | candidate, bar 0.95 | no | Scorer |
| `judge-ships` | `judgement`, exact, `relation`, spread `one` or `many` | release → change | `ships` | candidate, bar 0.95 | no | Fallback until `judge-relation` is measured for `one`; stays for `many`, which the Choice never matches |
| `judge-relation` | `judgement`, exact, `choice`, spread `one` | any → anchor | chosen | candidate, by behaviour | no | Jev's relation Choice for every other pair; its own receipt (§6.6) |

`anchor` in a rule's roles means any role whose row has `anchor: true`, so a new anchor role needs no rule edit. A work-level rule never runs from an anchor or a `release`, because a work-level link clusters and §4.4 forbids clustering PRs or deploys from text. Adding a non-anchor source, such as email, means adding its role to the `from` of `score-about` and `judge-about`.

**Why cued pairs have their own rules.** A cue makes a pair far easier, so if cued and uncued PR→ticket pairs shared one rule, the cued majority would carry the uncued ones over the gate. `score-cued` and `judge-cued` match only pairs that carry a `closing`, `linking`, `key` or `url` reference, and `score-implements` and `judge-implements` take the rest. Each population earns its own receipt.

**When the fallbacks go.** At launch the per-role-pair rows above `judge-relation` answer their pairs, and the relation Choice, asked in the same call, is stored as evidence on their links and scored by the eval. `judge-relation` replaces a fallback for a pair in a new model version once the eval reports it on ≥ 200 held-out links for that pair, with precision no worse than the fallback's on the same links. It still needs its own receipt to auto-accept. The Choice matches only `spread: one`, so it replaces only a fallback's `one` branch: a fallback that also matches `many`, such as `judge-ships` for a release that ships several work items, stays in the new version narrowed to `spread: many`, keeping a judge path for those events.

### Behaviour changes against main

`relation.ts` on main maps 11 names to a class, and anything else to `context`. The seed changes five behaviours. Each is a re-projection of `edges.rel_class` at one seq when the version ships (§4.1).

| Name | Main | Seed | Why |
|---|---|---|---|
| `refs` | cluster | context | 31 of 157 hard-set thread URL references are not labelled links, and PR→PR "stacked on" refs point at separate work. A writer that sends `refs` today merges work items; after this it doesn't. A writer that means "same work" sends `implements`, `discusses` or `child_of` |
| `from` | cluster | context (not named) | No adapter or preset writes it, and it says nothing about the relation. A writer that needs it gets a row in a new version |
| `touches` | context (not named) | shared | Plan §4.4 already needs shared `touches` for standups and digests |
| `contains` | shared | shared, as an alias of `ships` | Same behaviour, one name |
| `reply_to` | cluster | context, as an alias of `replies_to` | A trusted thread reply joined its root's work item without a judgement, so a reply that changed subject was clustered with it. A reply now joins work only through its own judged link (the `thread` signal hands it the root's link as a candidate). Slack's adapter (plan §8) still writes the `verified` reply edge |

`fixes` and `merged_as` keep cluster behaviour through `implements` and `child_of`. `about`, `follow_up_of` and `replies_to` are new.

## The cases from Charlie's brief, through one path

| Input | Evidence | Rule | Stored link | Tier |
|---|---|---|---|---|
| A Slack message with no link that reports a regression after a merge | Conversation, time, people, graph and retrieval signals, then the one judge shape | `judge-about`, then `judge-follow-up` against `judge-discusses` (later `judge-relation`) | the message `about` the PR's work item, plus an exact `follow_up_of` suggestion ([worked example](#worked-example-a-regression-reported-in-slack)) | two ranked links with confidence |
| A reply in that thread: "same for me on mobile" | The `thread` join (trusted `replies_to`, context), plus the `thread` signal returning the root's link as a candidate | `thread`, then `judge-about` | reply `replies_to` root, and its own judged work-level link | `extracted` context, plus an `inferred` link |
| A reply in that thread that changes subject: "unrelated, but the payments copy is wrong" | As above | `thread`, then the judge on its own shortlist | reply `replies_to` root only; the root's candidate scores low on same subject, and the reply's own candidates (#881) are judged | `extracted` context, plus whatever its own links score |
| PR body "Fixes ENG-12" | `reference`, cue `closing`, `human`, signed | `reference`, then `judge-cued` (before 5b, `score-cued`) | PR `mentions` ENG-12, plus PR `implements` ENG-12 at Jev's confidence | context, plus `inferred` until `judge-cued` has a receipt, then `auto` above the bar |
| PR body "Fixes #12", #12 an issue in the PR's repo, base = default branch | As above, with `owns` true | As above | As above, with `owns` as a feature | As above, until the GitHub `connected` event is ingested as `asserted` (later) |
| PR body "see #12" | `reference`, no cue, `number` | `reference`, then `judge-cued` | PR `mentions` issue 12, plus `implements` if Jev is confident | context, plus `inferred` |
| Slack thread naming a PR's URL | `reference`, `url` | `reference`, then `judge-discusses` | thread `mentions` PR, plus `discusses` at Jev's confidence | context, plus `inferred` |
| A session whose payload names the PR it opened, and the harness's own ref | `asserted` ref; the payload field is `agent` evidence | `writer` | session `implements` PR | `asserted` |
| The same payload field with no ref | `reference`, `url`, `agent` | `reference`, then `judge-run` | `mentions`, plus `implements` at Jev's confidence | context, plus `inferred` |
| A standup naming four tickets | `reference` ×4, names `many` | `reference`, then `judge-touches` | `mentions` each, plus `touches` each at Jev's confidence | context, plus `inferred`; never clusters |
| A standup naming nothing: "finished the importer, now on retries and the billing copy" | Signals only, names `none`; confident candidates in three work items, so spread `many` | `judge-touches` | `touches` each at Jev's confidence; no `about` | `inferred`; never clusters |
| A deploy | `structure`, `commit-sha` or `merge-sha` | `ships` | deploy `ships` each PR | `extracted`, shared |
| Linear, after launch (phase 11 preset) | The ticket's attachment webhook, signed through the preset, sends a ref `implemented_by` → PR | `writer` | PR `implements` ticket, through the inverse alias | `verified` |
| Linear "blocks" or "duplicate" relations | `asserted` | `writer` | New relation rows, `blocks` (context) and `duplicate_of` (cluster) | `verified` |
| Email, with a preset mapping | `In-Reply-To` becomes an `asserted` `replies_to` (through the `in_reply_to` alias); the body runs through the same patterns and signals | `writer`, `reference`, scored rules | A reply `replies_to` its parent; work-level and exact links as for Slack | as above |
| A doc tool or any webhook writer | The writer sends refs with any `rel` | `writer` | Stored as sent; a name the model doesn't know is context until a row names it | `asserted` |

Each new source adds role rows, pattern rows and a preset mapping. None of them changes the linker.

## Inference: where it is cheap and where it needs the gate

Deterministic, trusted and cheap, with a lookup and microseconds per event:

- `asserted` and `decision` evidence;
- structure through a **unique** join key whose value the system of record sets: the merge and deploy shas, and Slack's thread `ts` (which writes context `replies_to`, so it places a reply in its conversation and never bridges).

These are safe by construction for one reason: the system of record made the join itself, in fields nobody types. They fail only by resolving to the wrong subject, which the `same` attributes and key-space rule close. That rule is what removes the 164 dangling branch-key links on the confirm split.

Everything else is a claim about *meaning*: a cue a person typed, a reused branch, a bare number, a conversation, similarity and the judge. All of it goes through the scorer or the judge, with its confidence written on the link. None of it bridges without a person. A gate unit with a receipt writes `auto`, which is a labelled overlay that reads show and only triggers that opt in with `followAuto` follow (plan §4.1, §4.4, §4.5); it never changes persisted work items. Only a person's confirmation turns a scored link into a bridge. A relation is never invented here: Jev chooses only among the model's `choosable` rows, from their descriptions, or a fallback rule names the one relation asked about (§6.2). The Choice is a different question shape from the fallback's single Noul, so it is its own rule with its own calibration and receipt (§6.6).

Prior art lines up with this split. GitHub separates closing links from cross-references in its own timeline (`connected` against `cross-referenced`, [issue event types][gh-events]). Linear separates linking from closing words and stores links as issue attachments deduplicated by URL ([attachments][linear-att]). PROV separates an entity from the activity that generated it and the agent responsible ([PROV-O][prov]), which is our row, its `method`, its provenance and `decided_by`. In entity resolution, Fellegi–Sunter gives each evidence level its own weight, log₂(m/u), learned from data ([Splink][splink]). That is what a cue's prior becomes once real labels exist.

## Jev linking for any event

Charlie's case: "if ayush reports a bug in slack related to a pr that just merged this should be linked by jev?" Yes, through the same rows as every other event. Nothing below is specific to Slack, PRs or bugs, apart from the `follow_up_of` relation row, which is data.

### Worked example: a regression reported in Slack

All names, times and scores here are *illustrative*, not measured.

- 13:10. Mia posts in #checkout: "moving sessions to redis today, should fix the timeouts".
- 14:02. PR #884, "Move checkout sessions to Redis", merges. Mia wrote it and Ayush reviewed it. Its body says "Fixes ENG-401" ("Checkout session timeouts"), and someone confirmed `judge-cued`'s link, so #884 and ENG-401 are one work item. Mia's 13:10 message was linked `about` it at 0.91.
- 14:20. Deploy D-77 ships #884 and #881, "Payments page copy", through the trusted `ships` rule.
- 14:41. Ayush posts in #checkout: "checkout is 500ing for anyone with an old cart since the last deploy". The post has no URL, no key and no number.

**1. Deterministic.** No pattern matches, so there is no owner-recorded link and the message gets a shortlist.

**2. Candidates (signals).** Every list holds anchors that are open or had a lifecycle event inside the signal's window.

| Signal | What it returns |
|---|---|
| `thread` (conversation) | The message is top-level, so its burst: Mia's 13:10 message is 91 minutes earlier, outside the burst, so nothing |
| `usual` (history) | ENG-401's work item, because #checkout's confirmed links this month go mostly there, and ENG-377 |
| `words` (lexical) | ENG-401, #884, and ENG-377, an open ticket "Checkout button misaligned" |
| `meaning` (embedding) | #884, ENG-401, and #870, "Persist carts across sessions", which merged 12 days ago |
| `people` | #884, which Ayush reviewed; this needs his Slack and GitHub accounts joined under §9, and without the join the signal is silent |
| `recent` (time) | #884 and #881, which merged and shipped in the last 48 hours |
| `shipped` (graph) | #884 and #881, because D-77 `ships` both |

Reciprocal-rank fusion gives #884, ENG-401, #881, ENG-377 and #870. #884 and ENG-401 are in the same work item.

**3. Judge.** Five calls, one per candidate, each with the same card and shape. For #884 the Nouls come back high on same subject, close in time, problem or follow-up and shared object (checkout, carts), with same people high as well. The companion Noul says a relation holds, and the Choice picks `follow_up_of`. For #881 only close in time is high, and the companion is low. For ENG-401 same subject is high, but problem or follow-up is low, because the ticket asked for the change rather than causing the bug.

**4. Two levels.**

| Level | Rule | Link | Confidence | Shown as |
|---|---|---|---|---|
| Work | `judge-about` | message `about` ENG-401's work item, scored by the best candidate in it (#884) | 0.93 | "About: Checkout session timeouts · 0.93", first |
| Exact, at launch | `judge-follow-up` (fallback), which beats `judge-discusses` (0.55) on the same pair | message `follow_up_of` #884, with the Choice's answer stored in the evidence | 0.71 | "Possibly a regression from #884 · 0.71", below it |
| Exact, once `judge-relation` replaces the fallbacks | `judge-relation`, `follow_up_of` unit | message `follow_up_of` #884 | 0.68 | "Possibly a regression from #884 · 0.68", below it |
| Exact | either | #881 | 0.09 | Below `show`, so not written |

Only #884 and ENG-401 score at or above `show`, and they share one work item, so spread is `one` and the work-level rule runs. Had #881 also scored above `show`, the message would be about two work items, and it would get `touches` to each instead of `about`.

**5. Replies.** Five minutes later a reply in Ayush's thread says "same, only on mobile". The trusted `thread` join records it `replies_to` the root, which is context and joins nothing. The `thread` signal hands it the root's work-level link as a candidate with 0.93 as a feature, and the judge answers same subject and same conversation high, so it gets its own `about` link with no words in common. A later reply, "unrelated, but the payments copy is wrong", gets the same candidate, answers low on same subject, and is linked to #881's work, if anything, by its own judgement.

**6. Confidence and acceptance.** Each confidence is the rule's raw score passed through that rule's Platt calibration. Nothing auto-accepts, because neither rule carries a receipt. Even with one, an `auto` link would only show as an overlay and fire triggers that opt in; it would not make the message a member. If someone confirms the work-level link, the message becomes a member of ENG-401's work item, a bridge, so a trigger such as "tell the PR author when someone reports a problem on their work" can fire through the trusted view. If they confirm `follow_up_of`, it is a `shared` bridge to #884. A rejection blocks the pair for every relation (§4.3). Either decision is a label for both rules, and a confirmation adds to #checkout's `usual` history.

### What this needs, and what is not yet tested

- **Cost.** One call per shortlisted pair, up to 5 per event, where the linker at `d31a54f` sent one call per candidate group. That changes plan D8's "candidate groups are judged one per call" ([cost model](linking-research.md#cost-model)).
- **Choice was tried before, in another form.** #1240 tested a listwise Choice over *candidates* with a companion Noul on the hard set, and thread→ticket precision fell from 89% to 85% because the Choice over-picks. A Choice over *relations* for one pair is untested. That is why the fallbacks stay until it is measured.
- **Decomposed Nouls.** #1240 tested one extra scope Noul and did not adopt it. The six-Noul set is untested.
- **Platt per rule.** #1240's Platt per class brought thread→PR ECE from 0.210 to 0.037 on confirm without changing any verdict: calibration makes confidence honest, but it doesn't make links more separable.
- **Retrieval.** #1240 adopted a union of lexical and local-embedding candidates. On the bench's small synthetic regression slice, hybrid retrieval plus graph neighbours shortlisted 4/4 held-out exact PRs against 0/4 for lexical and people alone ([#1271 at `22be883`][bench]), but that run let retrieval see the full history, including events after each report. Replayed with only the events available when the report was written, an offline audit found 3/4, losing the +28h case, so 3/4 is the figure for live retrieval. The conversation, history and time signals and reciprocal-rank fusion are not yet measured.
- **Untested levers that send text to a new model:** contextual summaries per event and per work item ([Anthropic][contextual]), HyDE ([HyDE][hyde]), and a cascade that escalates Jev's middle band to a reasoning model ([SDE cascade][cascade]). Each needs its own disclosure entry and subprocessor listing under §6.6 before any use, and runs as its own producer with its own rule, calibration and receipt.

The bench's first committed results ([#1271 at `22be883`][bench]) are shortlist, cue and receipt-derived only, with no new Jev calls; they are summarised in [the research doc](linking-research.md#bench-results-so-far). The generic shape against the per-pair judge is not yet measured, because no sanctioned Jev key was available.

## Evaluation

- **One vocabulary.** The bench reads the same `LinkModel`. Each corpus adapter ships a label map from its relation names to model relations, committed before scoring. For the existing corpora: `touches` from a deploy becomes `ships`, `implements` from a commit becomes `child_of`, and session→PR becomes `implements`. A label whose relation isn't in the model fails the run. #1240's `impliedRel` default (`discusses` from a thread, `implements` otherwise) goes away.
- **The label maps are not allowed to grade themselves.** The same author wrote the model and the maps, which the review called partly circular. So every report also gives endpoint and behaviour agreement on the corpus's raw labels, which no map touches, and a map row that turns a raw-label miss into a hit is listed in the report. The maps are reviewed by the auditor who didn't write them before a gated run, and receipts come only from real labels written in the model's vocabulary, so no map is ever in a receipt's path.
- **Strictness per level.** An exact-level prediction counts only when its exact directed, canonical `(from, rel, to)` edge is labelled; another subject in the same work item is still wrong. A work-level `about` prediction counts when its target names the labelled work item of the source, which each corpus adapter derives from its exact labels before scoring.
- **The gate unit is the scored rule and its producer, and for the relation Choice the chosen relation** (decided by Charlie, 2026-12-04; the Choice split follows from its per-relation bars). Every result is reported per rule (the `method` column) and per tier, and for scored rules per gate unit (rule × producer, the scorer version or judge model id, × chosen relation for the Choice) × embedder × model version. #1240's three readings stay: pass (≥ 200 links, lower bound ≥ 0.97), measured failure (≥ 200 links, lower bound < 0.97) and too little support. A scored rule writes `auto` only with a receipt meeting every condition under [Gate receipts](#shapes-effect-schema). A trusted `structure` rule needs no receipt, but a measured failure on any held-out split, or any decoy it lets through, is a release blocker for that model version. All trusted rules together keep T3's ≥ 98% trusted-bridge precision.
- **Per scenario.** The scenario catalogue ([research](linking-research.md#scenario-catalogue)) reports shortlist recall, work-level and exact precision and recall, and decoys let through, per rule and scenario, so the common case can't hide a rare failure.
- **Held-out discipline is unchanged.** Bars chosen on dev are frozen and checked once. Re-choosing them needs a new split. Every gated run is appended to the invocation log.
- **What #1240's receipt becomes.** PR→ticket edge recall is an estimated 82.5%, across all tiers; it is not a run of this model. None of those edges is trusted under the seed: they are `inferred` links with confidence until `judge-cued` or `score-cued` has a receipt. Phase 4b.5 measures the real figure. #1240's `touches` class (deploys and standups) was a measured failure for the scorer, so standups start as `inferred` `touches` with their `mentions`, and deploys use the trusted `ships` key.

## Lean MVP

**Built in phase 4b, at launch:**

- the `LinkModel` schema and one seed file with the rows above (10 relations, 6 roles, 3 producers, 4 join keys, 3 cue classes, 4 patterns, 7 signals, 7 Nouls, 25 rules);
- one engine: resolve, join (with `same` and `live`), classify, match and tier, with key-space and time resolution, and trust computed on load;
- the provenance of every evidence item, with field authorship from the role rows;
- generic candidates from the signal rows, including the conversation and history signals, and work-level, exact, cued and run scorer rules (phase 4b.2); the judge shape built from the Noul and relation rows comes in phase 5b;
- Platt calibration per scored rule and producer, and the receipt checks per gate unit when the model loads;
- `relation.ts`'s map becomes a lookup in the model, behind the same `relationClass` function, with the four behaviour changes above;
- the eval's per-rule and per-scenario report and label maps.

There are no new tables, no migration, no new endpoint, no per-org model and no admin UI. `link_log` already stores `method`, `evidence` receipts, `confidence` and `rel`, and `edges.rel_class` already stores behaviour. When a model version changes the behaviour of an existing relation, `rel_class` is re-projected for that relation's edges at one seq.

**Trusted at launch:** writer refs, decisions, and the three unique owner keys (merge sha, deploy sha, and Slack thread, which only places a reply in its conversation). **No `auto` at launch:** no scored rule carries a receipt. Every text cue, Linear-ticket cues and GitHub closing words included, is an `inferred` link at the scorer's or Jev's confidence until its rule earns a receipt. That is stricter than the linker today, which trusts all three PR→ticket cues, and it is what "let Jev steer" means under the decided gate.

**Later, each on a concrete need:**

- ingesting the owner's own link events (GitHub `connected` and closing references, Linear attachments) as `asserted` evidence, so a cue isn't needed where the owner already says it;
- new intake the signal inventory lists (PR file paths, Slack reactions and channel topics, ticket comments; [research](linking-research.md#signal-inventory));
- per-org rows (Charlie, 2026-12-04: one shared model for now);
- `judge-relation` in place of each fallback, once measured;
- fitted per-rule weights in place of priors, over the Noul answers too;
- contextual summaries, HyDE or a reasoning-model cascade, each behind its own disclosure.

## Alternatives

| | A. #1240's (a), (b), (c) | **B. Link model as data, Jev steers (recommended)** | C. Learned evidence weights only |
|---|---|---|---|
| What it is | Rename `fixes` to `implements`, make bare #N `refs`, trust a thread's PR URL as `refs` with no gate | Relations, roles, keys, signals, Nouls and rules as one versioned data file over one engine; cues and provenance are features for the scorer and judge | Every reference, key and score is a feature; a per-org Fellegi–Sunter-style model picks the relation and trust |
| New source or use case | Code: patterns, the subject-kind table and the relation switch | Data rows plus a preset mapping | Data plus enough labels for that org |
| ID-free events | Not linked | Conversation, history, retrieval, people, time and graph signals, then the judge | Needs features someone writes |
| PR→ticket edge recall on confirm, estimated from #1240's receipt (all tiers, not a rerun) | 54.7% (1,118/2,044) | 82.5% (1,687/2,044), as `inferred` links at launch | Unknown without real labels |
| False bridges | Hard set: 31 of 157 thread URL references would cluster unrelated work | Only owner keys bridge without a person; a receipt adds `auto` overlay links, which never bridge | Only `asserted` links bridge until labels exist |
| Auto-accept at launch | None | None (a scored rule needs its own receipt, re-verified on load) | None |
| Migration from current code | Three constant edits in the 4b port | No DB change; `relation.ts` becomes a lookup; the 4b port writes the engine and data instead of per-source modules (*inferred*: about the same size); bench label maps | Rebuild the scorer and a labelling pipeline; 4b waits on real labels |

C is where B's scored rules go once real labels exist. It is a later scorer inside B, not a replacement for it.

## Phase impact

| Phase | Change |
|---|---|
| 4 | The GitHub and Slack presets mark each mapped field's author in the role rows, and keep `ts`, `threadTs`, `headRef`, `mergeCommitSha` and deploy `sha` as owner fields |
| 4b | 4b.1 builds the engine and the seed instead of per-source extractors: scoped join keys, provenance, key-space and time resolution, and trust computed on load. 4b.2 builds the shortlist from the signal rows (conversation, history, lexical, local embedding, people, time, graph) for any event without an owner-recorded non-context link, and writes the relation, level, calibrated confidence and tier from rules, with `auto` only for a scored rule with a valid receipt. 4b.3 builds `touches` membership from `shared` bridges, as now. 4b.5 reports per rule, level, producer and scenario, with label maps and derived work-item labels, and writes receipts. T3 adds the computed-trust and receipt checks. No new tables |
| 5 | No contract change. A link still returns `rel`, `tier`, `basis` (the rule's method) and `confidence`, and its evidence now includes provenance. The MCP tool descriptions and docs list relations generated from the model |
| 5b | One judge shape for every pair, over one evidence card: the Noul rows, the companion Noul and a Choice over the `choosable` relations, plus a fallback's single Noul while it exists. One call per pair. Calibration is per judge rule × judge model id, and receipts per gate unit: that pair, split by chosen relation for the relation Choice. A new relation needs no new prompt code |
| 6 | Predicates bridge by behaviour, as now; `touches` becomes shared and `refs` context, per the behaviour changes above. A trigger that filters on a relation is validated against the model when it is saved, and an unknown name is refused with a hint. `followAuto` is unchanged |
| 8 | 8.4 shows each event's links ranked by confidence, work level first, with their evidence, provenance and rule, and confirm and reject. 8.5's auto-accept switch lists which rules hold a receipt |
| 11 | 11.6, the Linear preset, is data: role fields with Linear's attachment as an `owner` field, and its attachment and relation webhooks as writer refs. Linear-ticket cues stay judge evidence; Linear's own link makes them unnecessary |

## Open question only Charlie can answer

**Decided by Charlie on 2026-12-04:** one shared link model for now, with no per-org rows; the auto-accept gate is per scored rule and producer, split by chosen relation for the relation Choice, each unit with its own receipt; and Jev steers, with cues and provenance as evidence and confidence deciding the link (plan §5.3, §18.2).

**Changed by Charlie on 2026-12-06: confident judge links join chains.** A judge link at confidence 0.85 or above is written `auto`, and so is a `judge-cued` link (the PR names the ticket's key and Jev agrees, 0.5 or above). `auto` links now join work: a cluster `auto` link merges work items and a shared one attaches a subject as `touches`, as a confirmed link does. Below the bar a judge link stays an `inferred` suggestion. A person can still reject any link, which removes it from the work. This replaces "no auto-accept at launch" and "auto never changes persisted work items" above for judge rules; scored rules other than the judge still need a receipt. Work state still follows its ticket, so a merged PR joined to an open ticket doesn't close it.

**May scenario-suite results count toward a receipt?** Under the decided gate a receipt needs 200 random real labels, so even `judge-cued`, which should be the easiest rule, starts as `inferred` links with Jev's confidence and turns `auto` only after real traffic is labelled ([how a rule earns auto-accept](linking-research.md#how-a-rule-earns-auto-accept)). Letting synthetic scenarios count would make cue links auto-accept at launch, but synthetic text measures our generator (finding 4), and Avazal's own history had 0 of 28 branch- or title-key links labelled. Recommended: no; label 200 random `judge-cued` links from Avazal's own org and the first design partners in the first weeks, which is fast because cue links are frequent.

## Reproduce

The bench lives on the linker branch. The script and its receipts are on [`hoplite/link-model-evidence-tally`][tally-branch] at `74d6ee0` (stacked on #1240's merge, `bd60dba`). From `packages/ledger`:

```sh
bun bench/linking/evidence-tally.ts confirm
bun bench/linking/evidence-tally.ts hard
bun bench/linking/evidence-tally.ts avazal
```

The script runs the deterministic stages only, with scoring, judging, embedding and identity ablated, so no Jev call is possible. The recall figures come from #1240's committed confirm receipt (`accuracy-confirm-semantic+manifest+judgeall-jev-1.14.0.json`, `test.classes["pr→ticket"]`). The bounds are exact one-sided Clopper–Pearson bounds, which for zero errors is 0.05^(1/n).

[accuracy]: https://github.com/charlietlamb/avazal/blob/bd60dba0789d042ad350bae2c301d658fad38793/docs/ledger/linking-accuracy.md
[tally]: https://github.com/charlietlamb/avazal/blob/74d6ee0cb9bb2e3144f940d454234961a90ad860/packages/ledger/bench/linking/evidence-tally.ts
[tally-branch]: https://github.com/charlietlamb/avazal/tree/74d6ee0cb9bb2e3144f940d454234961a90ad860/packages/ledger/bench/linking/results
[gh-close]: https://docs.github.com/en/issues/tracking-your-work-with-issues/using-issues/linking-a-pull-request-to-an-issue
[gh-events]: https://docs.github.com/en/rest/using-the-rest-api/issue-event-types
[linear-gh]: https://linear.app/docs/github
[linear-att]: https://linear.app/developers/attachments
[prov]: https://www.w3.org/TR/prov-o/
[splink]: https://moj-analytical-services.github.io/splink/topic_guides/theory/fellegi_sunter.html
[noul]: https://docs.typesafe.ai/primitives/noul
[contextual]: https://www.anthropic.com/news/contextual-retrieval
[hyde]: https://arxiv.org/abs/2212.10496
[cascade]: https://docs.typesafe.ai/cookbooks/sde_cascade
[bench]: https://github.com/charlietlamb/avazal/blob/22be883cb487ba68e896aaba7ea5c9d5a1534a9c/docs/ledger/linking-accuracy.md#paired-generic-judge-benchmark
