# L1 dev gold adjudication record

The L1 dev gold is the fixture gold plus the entries in `packages/ledger/bench/linking/corpora/synthetic/dev-adjudication.ts`, applied by `paired-suite.ts` when the dev world is built. This file records why each round of entries was made and what it can and cannot support. It covers the dev split only. The test split, the sealed confirm split, holdout and L4 are not changed by any entry.

Every entry here is a **dev label correction**. None is a held-out accuracy gain, and no number that moves because of one can back a held-out claim.

## Round 1: #1292

Raised by error analysis of the stored step-back runs. Unreachable gold PRs are dropped, companion PRs keep their work item but lose the `implements` edge, each follow-up PR keeps its `refs` edge to the primary PR it names, and the SIGN-28 relay message gets `discusses SIGN-28`. L1 dev gold after this round: 47 exact links, 47 work items.

## Round 2: #1298, regression twins

**What prompted it.** The overnight linker loop (#1297) reported two groups of its own L1 dev errors as suspected gold errors: the follow-up PRs' `refs` edges and the abandoned regression twins. So this round was triggered by a linker's errors, not by a blind review of the labels. It is a linker-triggered label correction.

**How it was decided.** Each case was judged from the as-of text alone: the focal event and what was visible when it happened. No linker output was used to decide a label, and no entry was added because a linker would then score higher. The entry was checked against the stored runs only afterwards.

**Follow-up PRs.** No change. #1292 already keeps `pull/<g>5 -refs-> pull/<g>4`. #1297 saw them as wrong because its base predates #1292.

**Abandoned twins.** The focal for a PR is its opening. The abandoned PR `pull/<g>3` opens an hour before its twin `pull/<g>4` opens and seven hours before it is closed, with the primary's title word for word. Both are attempts at the ticket, and nothing in the as-of view tells them apart. So `pull/<g>3 -implements-> ticket` is gold at the abandoned PR's own opening, in all four regression groups.

**Work item of the twin gold.** The new gold link names the primary work item (`<g>-primary`), because that is the ticket's item. The abandoned PR is deliberately **not** made a member of it. It stays alone in its decoy item (`<g>-abandoned`). This is the intended treatment, not an oversight:

- At its own opening, the abandoned PR implements the ticket, so an exact `implements` pick of the ticket, or a work pick of the ticket, is correct.
- From any later event (the thread, the deploy, the follow-up PR), a pick of the abandoned PR is an error at both levels. By then its closure is visible, the deploy carries the primary's merge SHA, and the follow-up names the primary. If the abandoned PR joined the primary item, those picks would earn work credit.

`dev-gold.test.ts` pins both halves for all four groups.

**Lookup rule.** A promoted entry takes the work item of its target. The target must belong to exactly one work item. If it belongs to none or to several, building the dev world throws and names the items, as does a promoted source that is not a dev event. Nothing is picked by position.

**Effect.** L1 dev gold goes from 47 to 51 exact links and from 47 to 51 work items; focals with no gold go from 52 to 48. On the 36 stored step-back runs (per-event D1, mean of 3 repeats, 93 focals, $0), baseline goes 72.4 → 76.7 and the routed structure/listwise arm 79.6 → 83.9. Arms that abstain on the abandoned PR lose instead (context-plain 62.0 → 57.7). These movements are label corrections on dev. They are not evidence that any linker got better.

## Scenarios 7102 and 7108 once #1292 and #1295 have both landed

Two fixture links point from a Slack message to a PR that opens a minute later: the 7102 field message to `pull/48` and the 7108 relay message to `pull/95`. Two mechanisms touch them.

- #1292 marks both `unreachable`, which removes the links when the dev world is built, and gives the 7108 relay `discusses SIGN-28` instead.
- #1295's D1 scorer has a general as-of rule (`goldAsOf`): a gold link whose target first appears after its source is not scored on the source; the later endpoint owns it, pointing back.

The adjudication runs first, because it is part of building the world, and the as-of rule runs at scoring time on whatever links are left. On the adjudicated L1 dev world the as-of rule therefore moves nothing: 0 of the 51 gold links have a target that appears after its source. The gold that applies on L1 dev is #1292's:

| Focal | Gold on L1 dev after both land |
| --- | --- |
| 7102 field message | None. Abstaining is correct. |
| 7108 relay message | `discusses SIGN-28`, which is visible when the message is sent. |
| `pull/48`, `pull/95` | No gold, and no link back to the message. For `pull/95`, `implements SIGN-28` stays an acceptable alternate in the arena scorer. |

The two treatments agree on the message focals' unreachable PR: neither scores the message for it. They differ in one place. #1295 measured on the fixture gold, where the two links move to the PRs. On the adjudicated world there is nothing to move, so the PRs own no link back, and #1295's "moved 2 of 48" figure describes the pre-adjudication world only. `unreachable` stays in the adjudication because the arena scorer (`arena/score.ts`) has no as-of rule of its own. On any world without adjudication entries (the test split, L2, L3, real data), #1295's as-of rule is the only treatment.
