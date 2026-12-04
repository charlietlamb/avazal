# Ledger link model: relations, evidence and trust as data

**Status: proposal for Charlie's approval.** This answers his review of the linking-accuracy hand-back ([#1240][accuracy]): "for another use case will we hard code a var? Don't think so maybe we should think about a flexible solution." It replaces that hand-back's recommendations (a), (b) and (c) with one general mechanism, and the matching edits to [plan.md](plan.md) §4.1, §5, §6, §13, §16, §17 and §18.2 are in the same PR. Every number below is measured by a command under [Reproduce](#reproduce) unless marked *inferred*. No Jev call was made for this work.

## Recommendation

**The code knows one link shape and one pipeline. What the relations are, which relation a piece of evidence implies, and how far each kind of evidence is trusted all live in one versioned data file, the link model.** Adding a source or a use case means adding rows to it, never a code path.

- **A link** is `(from, to, rel, evidence[], confidence, tier)`. This is the row `link_log` already stores: `method` names the rule that produced the link, and `evidence` holds receipts (event, field, span).
- **Evidence has one of six kinds**: `asserted`, `structure`, `reference`, `similarity`, `judgement` or `decision`. The kinds say how we know, not where the data came from, so they are the same for every source.
- **Relations are rows** with a behaviour (`cluster`, `shared` or `context`), an inverse and aliases. The UI, MCP, search and triggers read a link's relation and behaviour from those rows, with no per-relation code. A relation the model doesn't name is stored as sent and never bridges, as today.
- **Rules are rows.** Each says: evidence of this kind, with this cue, in this field, between these two roles, means this relation, at this status (`trusted`, `review` or `context`). The rows are matched in order and the first match wins. Roles such as `change`, `ticket`, `message` and `release` are generic, and role rows map each source's subjects onto them.
- **The tier follows from the evidence kind and the rule's status,** by one function defined once. Trust never depends on a relation's name or a source's name.
- **Trust is earned in one of two ways, both written as data and checked when the model loads.** A deterministic rule is `trusted` only with a **provenance** predicate. That predicate names the producer that records the link: the source whose preset received the provider payload, the fields that provider acts on, the namespace of targets it records links for, and any field conditions it applies. An event that fails the predicate falls through to the next rule. A scored rule is `trusted` (`auto`) only with a **gate receipt** for that exact rule and producer that passes the §17 bound. A rule with neither can never be `trusted`. "No auto-accept at launch" is just the seed's default, because no scored rule carries a receipt.

Under this model, "Fixes #12" in a PR body becomes a trusted `implements` link only when the PR arrived as a signed provider payload through the GitHub preset, #12 is an issue in the PR's own repository, and the PR targets the default branch. Those are the conditions under which GitHub itself closes the issue. "Fixes ENG-12" names a Linear ticket, and GitHub doesn't record that link: Linear does. So it is a `review` candidate with a high prior until Linear's own record arrives through the phase 11 preset. A bare "#12" becomes `mentions`, which is context, plus a scored `implements` candidate. A Slack thread that names a PR's URL becomes `mentions` plus a `discusses` candidate for review. None of these is a special case.

The hand-back's (b) is rejected on evidence. The adversarial hard set has 157 thread→PR URL references in its test split, and only 126 of them are labelled links (80.3%). That is under 200, so it is too little support for a gate verdict, but its upper 95% bound is 0.853, so the rule can't reach 0.97 there. As a trusted, clustering `refs` link, the other 31 would have merged unrelated work.

## What the evidence shows

Deterministic stages only (no scorer, judge or embedder), held-out `test` split, from [`evidence-tally.ts`][tally]. "Labelled" means the corpus labels a link between the same two subjects, under any relation. The bound is the exact one-sided 95% Clopper–Pearson bound.

| Rule (today's method) | From → to | Confirm split (synthetic) | Hard set (adversarial) | Reading |
|---|---|---|---|---|
| Closing words | PR → ticket | 349/349, bound 0.991 | 88/88 (173/173 with dev) | Pass on confirm; hard has too little support |
| Linear linking words ("ref", "part of") | PR → ticket | 182/182, bound 0.984 | none present | Too little support (< 200) |
| Ticket key in branch name | PR → ticket | 387/551. **All 164 misses point at tickets that never exist** (`SCAN-2`, `IN-2`, `LABEL-2`) | 34/34 | 387/387 once a key must resolve to a ticket that already existed |
| Ticket key in PR title | PR → ticket | none present | 16/16 test, 34/34 with dev | Too little support |
| Session payload PR URL | session → PR | 164/164, labelled `discusses` | 12/12, labelled `implements` | The two corpora disagree on the relation |
| Commit on PR branch | commit → PR | 5,740/5,740, labelled `implements` | 31/33 | Plan §5.1 already keeps this as a suggestion (reused branches) |
| Deploy sha | deploy → PR | 427/427, labelled `touches` | none labelled | Correct pairs under another name |
| PR URL in a thread | thread → PR | 129/129 | **126/157 (80.3%)** | Not safe to bridge without review |
| PR number in a thread | thread → PR | 327/457 (71.6%) | 20/40 | Not safe to bridge without review |
| Ticket key in a thread | thread → ticket | 880/976 pairs, of which 521 are labelled `touches` | 40/121 | Not safe to bridge without review |

Three findings follow from it.

1. **The 37.6% PR→ticket recall gap was naming, not accuracy.** In #1240's confirm receipt, 1,687 of 2,044 labelled PR→ticket edges have the right endpoints: 769 from chosen suggestions, 349 as `fixes` and 569 as `refs` (387 from branch keys and 182 from linking words). With one vocabulary, edge recall is **estimated** at 82.5%, against 37.6% today. The estimate canonicalises #1240's emitted edges by endpoint; it is not a run of the proposed model, and it counts every tier, suggestions included. The hand-back's (a) renames only `fixes`, which gives an estimated 54.7% (1,118 of 2,044) on the same basis.
2. **A relation is a function of the evidence and both roles, not of a keyword.** Linear's "ref ENG-1" in a PR links the PR to the issue without closing it ([Linear][linear-gh]), so it means `implements`. GitHub's "stacked on #12" between two PRs points at separate work, which is how the Avazal corpus labels it, so it means `refs`. The same cue means different things for different role pairs.
3. **Corpus labels are conventions too.** The two corpora name the same evidence differently: session→PR is `discusses` in one and `implements` in the other, deploy→PR is `touches` against the linker's `ships`, and commit→PR is `implements` against the linker's `child_of`. Exact-edge scoring then measures which convention won. The fix is one shared vocabulary, applied to labels by a mapping committed before scoring ([Evaluation](#evaluation)).

The synthetic generator writes these cues on purpose, so a 100% there measures whether the resolver finds the right target, not whether the cue means what we think. The hard set's decoys test meaning, and they are what separates conversational references from owner-recorded ones.

## The model

### Shapes (Effect Schema)

The sketch builds on `packages/ledger/src/schema` on main (`Rel`, `LinkMethod`, `Text`, `LinkTier`), with types derived from the schemas.

```ts
export const Behaviour = Schema.Literal("cluster", "shared", "context");
export const EvidenceKind = Schema.Literal("asserted", "structure", "reference", "similarity", "judgement", "decision");
export const RuleStatus = Schema.Literal("trusted", "review", "context");

const Name = Text(40).pipe(Schema.pattern(/^[a-z][a-z0-9_-]*$/));
const Names = Schema.Array(Name).pipe(Schema.maxItems(20));
const Probability = Schema.Number.pipe(Schema.between(0, 1));
const deterministic = new Set<string>(["structure", "reference"]);
const scored = new Set<string>(["similarity", "judgement"]);

export const Provenance = Schema.Struct({
	producer: Name,
	fields: Names,
	owns: Text(200),
	same: Schema.Array(Schema.Tuple(Text(80), Text(80))).pipe(Schema.maxItems(5)),
});

export const GateReceipt = Schema.Struct({
	rule: LinkMethod,
	ruleHash: Text(64),
	modelVersion: Text(40),
	producer: Text(80),
	split: Text(80),
	n: Schema.Int.pipe(Schema.greaterThanOrEqualTo(200)),
	correct: Schema.Int.pipe(Schema.nonNegative()),
	lower: Probability,
	bar: Probability,
	run: Text(80),
	resultHash: Text(64),
	at: Schema.DateTimeUtc,
}).pipe(
	Schema.filter(
		(receipt) => (receipt.correct <= receipt.n && receipt.lower >= 0.97) || "A receipt must pass the gate"
	)
);

export const Relation = Schema.Struct({
	name: Rel,
	behaviour: Behaviour,
	inverse: Rel,
	aliases: Schema.Array(Rel).pipe(Schema.maxItems(10)),
	description: Text(300),
});

export const Role = Schema.Struct({ name: Name, subject: Text(200), anchor: Schema.Boolean });

export const Pattern = Schema.Struct({
	name: Name,
	regex: Text(500),
	subject: Text(200),
	scope: Schema.Literal("exact", "keyspace", "repo"),
});

export const JoinKey = Schema.Struct({ name: Name, fields: Names, owners: Names, unique: Schema.Boolean });

export const Cue = Schema.Struct({ name: Name, words: Schema.Array(Text(40)).pipe(Schema.maxItems(50)) });

export const Rule = Schema.Struct({
	method: LinkMethod,
	kind: EvidenceKind,
	cue: Schema.optional(Name),
	key: Schema.optional(Name),
	fields: Schema.optional(Names),
	from: Schema.optional(Names),
	to: Schema.optional(Names),
	rel: Schema.optional(Rel),
	status: RuleStatus,
	provenance: Schema.optional(Provenance),
	prior: Schema.optional(Probability),
	bar: Schema.optional(Probability),
	receipt: Schema.optional(GateReceipt),
}).pipe(
	Schema.filter((rule) => {
		if (rule.status !== "trusted") {
			return true;
		}
		if (deterministic.has(rule.kind)) {
			return rule.provenance !== undefined || "A trusted deterministic rule names the producer that records it";
		}
		if (scored.has(rule.kind)) {
			return (
				(rule.receipt?.rule === rule.method && rule.receipt.bar === rule.bar) ||
				"A trusted scored rule carries its own passing gate receipt"
			);
		}
		return true;
	})
);

export class LinkModel extends Schema.Class<LinkModel>("LinkModel")({
	version: Text(40),
	relations: Schema.Array(Relation),
	roles: Schema.Array(Role),
	patterns: Schema.Array(Pattern),
	keys: Schema.Array(JoinKey),
	cues: Schema.Array(Cue),
	rules: Schema.Array(Rule),
}) {}
```

`LinkModel` is decoded once by a `LinkModelLive` layer from one file in `packages/ledger`. Its `version` becomes part of `linker_version`, so changing a row is a new version that re-derives machine rows by key, exactly as a new `LinkPolicy` version does today (§5.3). A rule without `rel` keeps the relation its evidence carries. Only `asserted` and `decision` evidence carry one: the writer's ref and the person's choice.

**Provenance.** A trusted deterministic rule applies to an event only when all four of these hold:

1. The event came from a signed provider payload through the preset of the source kind named in `producer` (§4.1, §8). A writer's API append doesn't qualify, even with identical text.
2. The match is in one of `fields`, which that provider acts on.
3. The resolved target matches `owns`, the namespace that provider records links for.
4. Each `same` pair of fields is equal.

If any condition fails, matching continues with the next rule, so the same text lands at `review` or `context`.

**Gate receipts.** A receipt counts only when every check below passes. When the model loads, `LinkModelLive` refuses the file if any check fails:

- It names this rule's `method`.
- Its `ruleHash` equals the hash of this rule's matching fields: kind, cue, key, fields, roles, relation and bar. Editing the rule voids the receipt.
- Its `producer` is the producer the rule runs as: the scorer version, or for `judgement` the judge model id and prompt version. A receipt from another producer doesn't count.
- Its `modelVersion` is an earlier version of this model in which the rule had the same hash and was `review`.
- Its `n` is at least 200 held-out links above `bar`, on a `split` not used to choose the bar.
- `lower` equals the exact one-sided 95% Clopper–Pearson bound recomputed from `correct` and `n`, and it is at least 0.97.
- Its `run` and `resultHash` appear in the eval's invocation log.

A receipt from another rule, another version or another producer never counts.

### What the code does, once

1. **Resolve.** Run every pattern over the title, text and string fields of `data`. Then apply the pattern's scope. `exact` is a full identity such as a URL. `keyspace` is a key such as `ENG-42`: it resolves only if a subject with that key space has already been seen in the org, and that subject existed when the source was written; until then the reference stays pending, under invariant 4. `repo` is a bare number, which resolves only inside the source's own repository. For each `JoinKey`, an event in an owner role claims the key's value, and another event carrying the same value links to the owner with `structure` evidence.
2. **Classify.** Roles come from the role rows by subject pattern. The cue is the named cue class whose words come just before the match, and an `against` cue (such as "unrelated" or "wrong link") is checked first.
3. **Match.** The first rule whose kind, cue, key, field, roles and provenance all match gives the relation and the status. Relation aliases and inverses canonicalise the result, so a writer's `fixes`, or a Linear `implemented_by` from the ticket's side, is stored as `implements` in the canonical direction.
4. **Tier.**

   | Evidence kind | `trusted` | `review` | `context` |
   |---|---|---|---|
   | `asserted` | `verified` from a signed provider payload through a preset (§4.1), else `asserted` | — | — |
   | `structure`, `reference` | `extracted` | No row of its own: a candidate, with the rule's prior as a feature | `extracted` with a context relation |
   | `similarity`, `judgement` | `auto` (the overlay, §4.4) | `inferred` | — |
   | `decision` | `confirmed` or `rejected` | — | — |

   Behaviour comes from the relation, so the bridge rule in §4.1 is unchanged: a bridge is a non-context relation at a bridging tier.
5. **Candidates.** A `review` match, or a reference that only matched a context rule, becomes a candidate when a scored rule exists for its role pair. That rule names the relation the scorer and the judge are asked about. Blocking, scoring, two-key and Jev then run as today, with the match as one feature.
6. **Producers and gate units.** Each scored rule has exactly one kind, so it has one producer: `similarity` rules run as the scorer, and `judgement` rules run as the judge. A link's evidence kind is that of the producer whose score decided it. A link Jev judged is `judgement` evidence, even though the scorer shortlisted it and deterministic matches fed it features. Features never change the gate unit. No rule combines producers, so the scorer's rule and the judge's rule are each gated by their own receipt, as §5.3 requires.

None of these steps names a source, a keyword or a relation.

### Seed for launch

These rows replace `relation.ts`'s map and the linker spike's `mention-patterns.ts`, `subject-kind.ts`, `policy.ts` priors, `extract.ts` envelope map and `resolve.ts` relation switch.

**Relations**

| Name | Behaviour | Inverse | Aliases | Meaning |
|---|---|---|---|---|
| `implements` | cluster | `implemented_by` | `fixes`, `closes`, `resolves` | A does the work B asks for |
| `child_of` | cluster | `parent_of` | `reply_to`, `reviews`, `checks`, `merged_as` (inverse) | A is part of B: a reply, comment, review or commit |
| `discusses` | cluster | `discussed_in` | — | A is a conversation about exactly B's work |
| `ships` | shared | `shipped_by` | `deploys`, `contains` | A delivers B |
| `touches` | shared | `touched_by` | — | A covers B among several, such as a standup or digest |
| `refs` | context | `referenced_by` | `references`, `relates_to` | A points at related but separate work |
| `mentions` | context | `mentioned_by` | — | A names B and claims nothing |

`part_of`, `merged_into` and `same_person` stay ledger-owned, and writers can't send them.

**Roles.** `change` (anchor) is `github:*/pull/*`. `ticket` (anchor) is `linear:*` and `github:*/issues/*`. `commit` is `github:*/commit/*`. `release` is `github:*/deployments/*`. `message` is `slack:*`. `session` is `agent:*`.

**Patterns.** GitHub pull, issue and commit URLs and Linear issue URLs (`exact`), `owner/repo#N` (`exact`), ticket keys (`keyspace`), and `#N` and "PR N" (`repo`).

**Join keys.** `sha`, which is unique and owned by commits and merges. `thread`, which is unique and owned by thread roots. `branch`, which is not unique and is owned by opened PRs.

**Producers.** `github` and `slack` are the phase 4 presets, which verify the provider's signature at the door. `agent` is Avazal's own run harness, which appends a session as the run (§11).

**Cues.** `closing` is GitHub's nine closing words plus Linear's closing words ([GitHub][gh-close], [Linear][linear-gh]). `linking` is Linear's non-closing words. `against` holds the hedge phrases the linker uses today, which become features to fit on labels, as §5.3 already says.

**Rules**, in order. The first match wins. Deterministic rules carry today's priors as `prior` (closing word 0.99, title key 0.98, URL 0.97, branch key 0.97, bare key 0.95), which the scorer reads as a feature. Scored rules carry the §5.3 bars as `bar`.

| Method | Kind, cue, key or field | From → to | Rel | Status | Provenance (producer · fields · owns · same) | Why |
|---|---|---|---|---|---|---|
| `writer` | `asserted` | any | as sent | trusted | — (the tier records it: §4.1) | The writer says so; `verified` only from a signed provider payload through a preset |
| `decision` | `decision` | any | as decided | trusted | — | A person decided (§4.3) |
| `against` | `reference`, cue `against` | any | `mentions` | context | — | Hedged or negated |
| `closing-word` | `reference`, cue `closing` | change → ticket | `implements` | trusted | `github` · title, body · `github:*/issues/*` in the PR's repo · base ref = default branch | GitHub closes the issue from these words, then and only then |
| `cue-implements` | `reference`, cue `closing` | change, commit → ticket | `implements` | review, prior 0.99 | — | Linear records these links, not GitHub. 349/349 on confirm |
| `linking-word` | `reference`, cue `linking` | change, commit → ticket | `implements` | review, prior 0.97 | — | Linear links on them without closing. 182/182 on confirm |
| `key-title` | `reference`, field `title` or `data.headRef` | change, session → ticket | `implements` | review, prior 0.98 | — | Linear links by an ID in the title or branch. 387/387 resolved on confirm, 34/34 hard, but 0/28 labelled on Avazal's own history |
| `session-payload` | `reference`, field `data.prUrl` | session → change | `implements` | trusted | `agent` · `data.prUrl` · `github:*/pull/*` | The run records the PR it opened. 164/164 and 12/12 |
| `sha` | `structure`, key `sha` | release → change, commit | `ships` | trusted | `github` · `data.sha` · `github:*` in the same repo | A unique key in the deploy payload. 427/427 |
| `sha-merge` | `structure`, key `sha` | commit → change | `child_of` | trusted | `github` · `data.mergeCommitSha` · `github:*/pull/*` | A unique key |
| `thread` | `structure`, key `thread` | message → message | `child_of` | trusted | `slack` · `data.threadTs` · `slack:*` in the same channel | A unique key |
| `branch` | `structure`, key `branch` | commit, session → change | `child_of` | review | — | Branch names get reused (§5.1) |
| `cross-ref` | `reference` | change → change | `refs` | context | — | Separate work, as in the Avazal history |
| `reference` | `reference` | any | `mentions` | context | — | Naming is not a claim |
| `score-discusses` | `similarity` | message → change, ticket | `discusses` | review, bar 0.97 | — | Scorer; gated on its own receipt |
| `judge-discusses` | `judgement` | message → change, ticket | `discusses` | review, bar 0.97 | — | Jev; never `auto` at launch (§5.3) |
| `score-implements` | `similarity` | change, session → ticket | `implements` | review, bar 0.97 | — | Scorer; gated on its own receipt |
| `judge-implements` | `judgement` | change, session → ticket | `implements` | review, bar 0.97 | — | Jev; never `auto` at launch |
| `score-ships` | `similarity` | release → change | `ships` | review, bar 0.95 | — | Scorer; gated on its own receipt |
| `judge-ships` | `judgement` | release → change | `ships` | review, bar 0.95 | — | Jev; never `auto` at launch |

Every PR→ticket target in the three corpora is a Linear ticket, so with this seed no PR→ticket link from PR text is trusted at launch. Those pairs reach people as `score-implements` suggestions, with the cue's prior as their strongest feature, until the phase 11 Linear preset delivers Linear's own attachment through `writer` as `verified`. This is stricter than the linker today, which trusts all three cues. Charlie decides this (open question 1).

## The cases from Charlie's brief, through one path

| Input | Evidence | Rule | Stored link | Tier |
|---|---|---|---|---|
| PR body "Fixes #12", from a signed GitHub payload through the preset, base = default branch | `reference`, cue `closing`, resolved to an issue in the PR's repo | `closing-word` | PR `implements` issue 12 | `extracted`, bridges |
| The same text sent by a writer, or a PR into a feature branch | `reference`, cue `closing`, provenance fails | `cue-implements`, then a `score-implements` candidate | an `inferred` `implements` if scored | suggestion |
| PR body "Fixes ENG-12" | `reference`, cue `closing`, Linear ticket | `cue-implements` | as above | suggestion until Linear's record arrives (phase 11) |
| PR body "see #12" | `reference`, no cue | `reference`, plus a `score-implements` candidate | PR `mentions` issue 12, plus an `inferred` `implements` if scored | context, plus a suggestion |
| Slack thread naming a PR's URL | `reference`, `exact` | `reference`, plus a `score-discusses` candidate | thread `mentions` PR, plus an `inferred` `discusses` | context, plus a suggestion |
| Linear, after launch (phase 11 preset) | The ticket's attachment webhook, a signed provider payload through the preset, sends a ref `implemented_by` → PR (`asserted` evidence) | `writer` | PR `implements` ticket, through the inverse alias | `verified` |
| Linear "blocks" or "duplicate" relations | `asserted` | `writer` | New relation rows, `blocks` (context) and `duplicate_of` (cluster) | `verified` |
| Email, with a preset mapping | `In-Reply-To` becomes an `asserted` `child_of`; the body runs through the same patterns | `writer`, `reference` | A reply `child_of` its parent; PR URLs become `mentions` plus `discusses` candidates | as above |
| A doc tool or any webhook writer | The writer sends refs with any `rel` | `writer` | Stored as sent; a name the model doesn't know is context until a row names it | `asserted` |
| Jev (5b) on a candidate | `judgement`: model, answer, and the retrieval feature | `judge-*` | `inferred` until that rule has its own receipt for that judge model, then `auto` | review |

Each new source adds role rows, pattern rows and a preset mapping. None of them changes the linker.

## Inference: where it is cheap and where it needs the gate

Deterministic and cheap, with a regex, a lookup and microseconds per event:

- `asserted` and `decision` evidence;
- structure through a **unique** join key in a provider's own payload;
- references whose provenance holds: the producer that delivered the bytes is the one that acts on them for that target.

These are safe by construction for one reason: the link is the one the system of record makes from the same bytes, under the same conditions. GitHub records a closing link for its own issue when the PR targets the default branch. A Linear link arrives as Linear's own attachment, not as GitHub text. The only way they fail is by resolving to the wrong subject, which the key-space and time rule closes. That rule is what removes the 164 dangling branch-key links on the confirm split.

Everything else is a claim about *meaning*. That covers a conversation naming a PR, a reused key, a bare number, similarity and the judge. All of it goes through the scorer, the two-key rule and review. A relation is never invented here: the scored rule for the role pair names the one relation asked about, and Jev's question takes that relation's description from the model (§6.2). Asking Jev to choose among relations is a different question shape, and it would need its own calibration (§6.6), so it is not part of the MVP.

Prior art lines up with this split. GitHub separates closing links from cross-references in its own timeline (`connected` against `cross-referenced`, [issue event types][gh-events]). Linear separates linking from closing words and stores links as issue attachments deduplicated by URL ([attachments][linear-att]). PROV separates an entity from the activity that generated it and the agent responsible ([PROV-O][prov]), which is our row, its `method` and `decided_by`. In entity resolution, Fellegi–Sunter gives each evidence level its own weight, log₂(m/u), learned from data ([Splink][splink]). That is what the measured status of a `review` rule becomes once real labels exist.

## Evaluation

- **One vocabulary.** The bench reads the same `LinkModel`. Each corpus adapter ships a label map from its relation names to model relations, committed before scoring and derived only from the relation descriptions. For the existing corpora: `touches` from a deploy becomes `ships`, `implements` from a commit becomes `child_of`, and session→PR becomes `implements`. A label whose relation isn't in the model fails the run. #1240's `impliedRel` default (`discusses` from a thread, `implements` otherwise) goes away.
- **Unchanged strictness.** A prediction counts only when its exact directed, canonical `(from, rel, to)` edge is labelled. Another subject in the same work item is still wrong. Endpoint and behaviour agreement stay diagnostics.
- **The gate unit is the scored rule and its producer** (proposed; the decided unit is the relation class until Charlie rules, open question 3). Every result is reported per rule (the `method` column) and per tier, and for scored rules per rule × producer (scorer version, or judge model id) × embedder × model version. #1240's three readings stay: pass (≥ 200 links, lower bound ≥ 0.97), measured failure (≥ 200 links, lower bound < 0.97) and too little support. A scored rule turns `trusted` (`auto`) only when a random real labelled sample passes, no synthetic set is a measured failure, and that pass is recorded as a receipt meeting every condition under [Gate receipts](#shapes-effect-schema). A deterministic `trusted` rule needs its provenance predicate, not a receipt, but a measured failure on any held-out split, or any decoy it lets through, demotes it to `review`. All trusted rules together keep T3's ≥ 98% trusted-bridge precision.
- **Held-out discipline is unchanged.** Bars chosen on dev are frozen and checked once. Re-choosing them needs a new split. Every gated run is appended to the invocation log.
- **What #1240's receipt becomes.** PR→ticket edge recall is an estimated 82.5%. That figure canonicalises #1240's emitted edges by endpoint across all tiers; it is not a run of this model. Because every corpus ticket is in Linear, none of those edges is trusted under the seed: they are candidates and suggestions. Phase 4b.5 measures the real figure. #1240's scored verdicts carry over to the scorer rules: PR→ticket under `score-implements`, and thread→PR and thread→ticket under `score-discusses`. Its `touches` class (deploys and standups) is a measured failure, so a deploy stays a `score-ships` candidate and a standup naming several tickets stays one `mentions` per ticket, as §5.1 already treats multi-key messages.

## Lean MVP

**Built in phase 4b, at launch:**

- the `LinkModel` schema and one seed file with the rows above (7 relations, 6 roles, 3 producers, 3 join keys, 3 cue classes, 20 rules);
- one engine: resolve, classify, match (with provenance) and tier, with key-space and time resolution;
- the receipt checks when the model loads;
- `relation.ts`'s map becomes a lookup in the model, behind the same `relationClass` function;
- the eval's per-rule report and label maps.

There are no new tables, no migration, no new endpoint, no per-org model and no admin UI. `link_log` already stores `method`, `evidence` receipts, `confidence` and `rel`, and `edges.rel_class` already stores behaviour. When a model version changes the behaviour of an existing relation, `rel_class` is re-projected for that relation's edges at one seq.

**Trusted at launch:** only the rules with a provenance predicate: GitHub closing words into a GitHub issue in the PR's repository on the default branch, the run's own PR URL, and the deploy, merge and thread keys. Linear-ticket cues, which the linker trusts today, become candidates (open question 1). **No `auto` at launch:** no scored rule carries a receipt.

**Later, each on a concrete need:**

- ingesting the owner's own link events (GitHub `connected` and closing references, Linear attachments) as `asserted` evidence, so a text cue isn't needed where the owner already says it;
- per-org rows;
- judge-chosen relations;
- fitted per-rule weights in place of priors.

## Alternatives

| | A. #1240's (a), (b), (c) | **B. Link model as data (recommended)** | C. Learned evidence weights only |
|---|---|---|---|
| What it is | Rename `fixes` to `implements`, make bare #N `refs`, trust a thread's PR URL as `refs` with no gate | Relations, roles, patterns, cues and rules as one versioned data file over one engine | Every reference, key and score is a feature; a per-org Fellegi–Sunter-style model picks the relation and trust |
| New source or use case | Code: patterns, the subject-kind table and the relation switch | Data rows plus a preset mapping | Data plus enough labels for that org |
| PR→ticket edge recall on confirm, estimated from #1240's receipt (all tiers, not a rerun) | 54.7% (1,118/2,044) | 82.5% (1,687/2,044), as suggestions at launch | Unknown without real labels |
| False bridges | Hard set: 31 of 157 thread URL references would cluster unrelated work | None added; the 164 dangling branch keys are removed, and text cues bridge only with provenance | Only `asserted` links bridge until labels exist |
| Auto-accept at launch | None | None (a trusted scored rule needs its own passing receipt, checked on load) | None, and text-derived work items are mostly gone |
| Migration from current code | Three constant edits in the 4b port | No DB change; `relation.ts` becomes a lookup; the 4b port writes the engine and data instead of per-source modules (*inferred*: about the same size); bench label maps | Rebuild the scorer and a labelling pipeline; 4b waits on real labels |
| §16 impact | None | 4b reshaped, not grown; 5, 5b and 6 read the model | 4b moves after launch; 6 has few bridges to fire on |

C is where B's `review` rules go once real labels exist. It is a later scorer inside B, not a replacement for it.

## Phase impact

| Phase | Change |
|---|---|
| 4b | 4b.1 builds the engine and the seed instead of per-source extractors, with provenance, key-space and time resolution, and branch-name joins and Linear-ticket cues as `review` rules. 4b.2 writes the relation and tier from rules, and `auto` only for a scored rule with a valid receipt. 4b.5 reports per rule and producer with label maps, and writes receipts. T3 adds provenance and receipts. No new tables |
| 5 | No contract change. A link still returns `rel`, `tier`, `basis` (the rule's method) and `confidence`. The MCP tool descriptions and the docs list relations generated from the model |
| 5b | The link question takes its relation and description from the `judge-*` rule. Judge answers are `judgement` evidence, and calibration and receipts are per judge rule × judge model id. A new relation needs no new prompt code |
| 6 | Predicates bridge by behaviour, as now. A trigger that filters on a relation is validated against the model when it is saved, and an unknown name is refused with a hint. `followAuto` is unchanged |
| 8, 11 | The dashboard labels relations from the model. The Linear preset in phase 11 is data only |

## Open questions only Charlie can answer

1. **Should Linear-ticket cues in PR text be suggestions until phase 11?** These are closing words, Linear's linking words, and a ticket ID in a PR title or branch. GitHub delivers the bytes, but Linear records the link, so no launch producer can satisfy their provenance. Under the seed they are candidates with high priors, and every PR→ticket pair in the corpora is affected. The alternatives are to let a deterministic rule earn `trusted` from a gate receipt, as scored rules do (synthetic evidence: key-title 387/387 on confirm, but 0/28 labelled on Avazal's own history), or to bring the Linear preset forward from phase 11, which adds scope. Recommended: suggestions until phase 11.
2. **Should orgs be able to add their own relations or rules?** Recommended: no for now. There is one global model, and it grows by release. Per-org rows are a later table with the same schema, added only for a concrete use case.
3. **Should the auto-accept gate unit move from relation class to scored rule and producer?** On 2026-12-04 Charlie decided per relation class (plan §5.3, §18.2). The bars and the bound don't change, but a scorer rule and a judge rule for the same relation would each need their own receipt. Recommended: per rule and producer, because otherwise one class's pass could carry a producer that was never measured. Until he decides, the class-level gate applies.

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
