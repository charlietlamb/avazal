# Benchmark v2 for event linking

Benchmark v2 replaces the small synthetic L1 set as the yardstick for the 95% per-event D1 target in [the linking program](linking-program.md). It is scored with the committed D1 scorer (`bench/linking/arena/event-score.ts`) and runs through the arena like every other tier. The research it follows is in [benchmark-v2-research.md](benchmark-v2-research.md).

## Releases

| Version | Split | Focals | Events in world | Gold links | Paid spend |
|---|---|---|---|---|---|
| v2.0-dev | dev | 319 | 2,639 | 1,744 | $0 |
| v2.1-dev | dev | 315 | 2,639 | 1,693 | $0 |

v2.1-dev adds the blind second labels and drops the 48 disputed chat and ticket labels from the gate. Test and confirm are built but held in this thread (`corpora/v2/held/`, git-ignored). Their labels never leave it.

### v2.1-dev focals per stratum

| Stratum | Focals | With gold | No-link | Ask | Label source |
|---|---|---|---|---|---|
| commit | 40 | 8 | 32 | 0 | structural |
| pr-id | 40 | 39 | 1 | 0 | structural, plus generator `implements` to origin tickets |
| pr-free | 40 | 40 | 0 | 0 | structural, plus generator `implements` |
| comment-review | 40 | 40 | 0 | 0 | structural |
| deploy | 40 | 40 | 0 | 0 | structural |
| ticket | 35 | 9 | 26 | 0 | generator + blind Sonnet agreement |
| chat-id | 40 | 40 | 0 | 0 | generator + blind Sonnet agreement |
| chat-free | 40 | 17 | 18 | 5 | generator + blind Sonnet agreement |

No-link rates are the natural rates of the source, not targets: most commits are pushed before their PR opens, so they carry no as-of link (the PR carries it, see below), and most tickets are new work.

## Run it

```sh
cd packages/ledger
bun run arena --approach <slug> --tier V2 --split dev          # live with TYPESAFE_API_KEY, --dry for the fake judge
bun bench/linking/corpora/v2/report.ts <arena result json>    # D1, legacy and exact-only per stratum with Wilson and Clopper-Pearson intervals, cost, p50/p95 latency
```

`arenaTier("V2", "dev")` returns the usual `{ world, focals, familyOf }`; `familyOf(focal)` is the stratum. `arenaTier("V2", "test")` throws outside this thread.

## Sources

- **Avazal's own GitHub history** (`charlietlamb/avazal`, 2026-10-18 to 2026-12-04): 1,211 PRs, 3,079 commits, 588 PR comments, from the existing snapshot (`corpora/avazal/snapshot`), plus deploy-server, deploy-web and desktop-release workflow runs (`corpora/v2/raw/*.jsonl`, run metadata only). PRs, commits, comments and deploys are real events with structural gold.
- **Generated chat and tickets.** Four batches of 8 concurrent real merged PR trails each (`.work/dev/packets-*.json`, built by `packets.ts`) were given to Claude Opus 5.5 with [GENERATE.md](../../packages/ledger/bench/linking/corpora/v2/GENERATE.md). Each returned about 100 Slack messages and 10 Linear-style tickets written around those trails, with its intended links (`generated/dev/batch-*.json`). 392 messages, 39 tickets.
- **Tone.** Vague, lowercase, to-do-list style, references by description rather than ID (about 20% of messages carry an ID), threads that drift and reply to older messages, concurrent workstreams sharing vocabulary ("panes", "agent runs", "corners"), and natural noise (lunch, wifi, unrelated customer questions). No real Autumn Slack was read: no history-reading Slack connection exists yet, so every tone pattern is from the brief, not from real data. When one exists, only derived statistics and paraphrases will be committed, and this section will say which patterns came from it.
- **Public sources** (Lean Zulip + mathlib4, Public Jira + Apache PRs, as surveyed in the linking program) are not used yet. They are planned for thin strata in test and confirm.

## Gold rules

1. **As-of.** Each event is scored at its own time with only what existed then. A link whose target does not exist yet belongs to the later endpoint and points back at the earlier one:
   - A PR's opened event `contains` every commit authored at or before it. A commit pushed after the PR opened is `child_of` the PR.
   - A ticket created before its PR opened is `implements`-linked from the PR's opened event. A ticket created after the PR opened carries a `refs` link to the PR instead.
   - A message whose target appears later is marked `disputed` and excluded until adjudicated (none in v2.0-dev).
2. **Structural gold** (`source: structural`, confidence 1): PR comment `child_of` PR; deploy run `ships` the merged PR whose merge commit it built, for any run conclusion; `#N` or PR URLs in a PR body or commit message `refs` that PR when it is already open. PR bodies that cite other PRs have the reference stripped for half of those PRs, picked by hash, so `pr-free` holds real cross-PR links without an identifier.
3. **Generator gold** (`source: generator`, confidence 0.8, 0.5 for `ask`): the generator's intended links for chat and tickets. Every target is checked against the as-of rule at build time.
4. **`ask`** means a careful teammate with the as-of view could not tell which work is meant. Abstaining is correct, any link is wrong.
5. **Strata.** Commit, PR opened with or without an identifier in the shown text, PR comment, deploy run, ticket created, Slack message with or without an identifier.

## Label quality

Every label records `source`, `confidence`, `status` (`gold` or `disputed`) and a note (`corpora/v2/label.ts`). Only `gold` labels reach the scorer.

- **Blind second labels.** `blind.ts` exports each chat and ticket focal with the surrounding Slack messages, tickets and PR opened and merged events, all real PRs included, and no generator labels. The labellers follow [BLIND.md](../../packages/ledger/bench/linking/corpora/v2/BLIND.md) and may use only events before the focal. Claude Sonnet 5.5 labelled all 431. GPT-6.2 Sol, the second model family, labelled a hash-picked 20% sample (84) in a separate thread. Both files are in `corpora/v2/labels/`. Labels are compared on verdict and target set.
- **Agreement (v2.1-dev).**

  | Pair | Agree | Rate |
  |---|---|---|
  | generator vs Sonnet | 385 / 431 | 89.3% |
  | generator vs Sol | 80 / 84 | 95.2% |
  | Sonnet vs Sol | 78 / 84 | 92.9% |

  A label that every blind labeller agrees with becomes `generator+llm` (confidence 0.95, or 0.8 for `ask`). Any disagreement marks it `disputed`. The 48 disputed labels are in `labels/queue.json` with the event text, the proposal and each labeller's answer, for Charlie's morning review. A decision goes in `labels/adjudication.json` as `{ focal, verdict, links, by }`, after which the label becomes `adjudicated` with confidence 1 and rejoins the gate. Most disputes are the generator linking a vague message that the blind labeller found ambiguous or unlinked. The generator knew which trail it wrote about, but a teammate also sees unrelated PRs merging at the same time.
- **Known limits.** Excluding disputes leaves the hardest chat out of the gate until it is adjudicated, so chat-free D1 is optimistic until then. The chat is written by one model family (Claude), so Claude-based linkers may find it easier. The Sol sample checks label quality, not style. Relations inside a link verdict are not cross-checked yet.

## Splits

| Split | Window (UTC) | Status |
|---|---|---|
| dev | 2026-10-18 to 2026-11-20 | Open |
| test | 2026-11-21 to 2026-11-28 | Held for gated measurement |
| confirm | 2026-11-29 to 2026-12-04 16:00 | Sealed, following `bench/linking/confirm/` |

**Deviation from the linking program.** The program asks for two-week buffers between windows. Avazal's history spans seven weeks, so the buffers are one day. Instead, every trail (a PR with all its commits, comments, deploys, chat and tickets) must fall wholly inside one window, and trails that cross a boundary are dropped. The coordinator approved this on 2026-12-05.

## Release sampling

`release.ts` takes up to 40 gold focals per stratum, at most 5 per trail or thread, ranked by a hash of the event key so reruns are stable and natural rates hold. Stratum weights for the provisional weighted score are in `spec.ts`. They are frozen once test is first measured, and top-ups count only toward their own stratum.

## Baseline

The arena `baseline` with the fake judge (`--dry`, no spend), on v2.1-dev:

| Stratum | n | D1 | Wilson 95% |
|---|---|---|---|
| commit | 40 | 80.0% | 65.2–89.5 |
| pr-id | 40 | 2.5% | 0.4–12.9 |
| pr-free | 40 | 0% | 0–8.8 |
| comment-review | 40 | 0% | 0–8.8 |
| deploy | 40 | 0% | 0–8.8 |
| ticket | 35 | 74.3% | 57.9–85.8 |
| chat-id | 40 | 35.0% | 22.1–50.5 |
| chat-free | 40 | 40.0% | 26.4–55.4 |
| **all** | 315 | 28.3% | 23.6–33.5 |

The baseline makes no decisions at all for PR comments, deploys or PR→commit, so those strata score 0%. The gold is there; the baseline approach just does not emit structural edges. The live-judge baseline is next.
