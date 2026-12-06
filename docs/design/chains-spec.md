# Chains spec

Source: Paper file "Avazal · Ledger", page "Web product", row at y=6411 and y=7391: 02c Chains v2 · many sources, 02d Chain v2 · across sources, 02e Chain v2 · one source, closed, 02f Chains v2 · empty, 02g Chains v2 · loading. They replace 02 Chain and 02a Chains. The board changes first, then this spec, then the code.

Decisions the boards carry:

- A chain's state comes from its anchor's source: open, in review, in progress, deploy failed, shipped (merged or done), closed (a pull request closed without merging) and canceled (a ticket canceled or marked duplicate). A closed pull request never reads Todo.
- The key is never truncated. The anchor icon before it names the source the key belongs to: `owner#N` is GitHub, `KEY-N` is Linear, anything else uses the first source.
- No coloured text. Diff counts on the pull request card are `ink-faint` mono. State colour lives only in the dot.
- Person rendering goes through `eventPerson` and `PersonAvatar`, so profile photos show wherever the person has one.

## List (02c, 02f, 02g)

Groups: Open, Shipped, Closed (closed and canceled), each with its count in `ink-subtle`. Rows are flat, 36px, fixed lanes so columns line up:

| Lane | Width | Content |
|---|---|---|
| Anchor | 22px (hidden under `sm`) | Source icon of the key |
| Key | 104px | Full key, tabular nums |
| Title | grows | Title; `ink-muted` when closed or canceled |
| Sources | 96px | Up to three source icons joined by 10px connectors |
| State | 112px | Dot + label |
| People | 64px | Overlapping avatars |
| Time | 48px | Last activity |

Empty (02f): `EmptyState variant="art"` with the chain art. "No chains this week" (or the range in use) and an outline "Show this month"; with filters, "No chains match these filters" and "Clear filters".

Loading (02g): `SkeletonScope` over one group of six placeholder rows (`chain-list-skeleton.tsx`). The route prefetches the list so a warm load shows no skeleton.

## Chain page (02d, 02e)

Heading: anchor icon, key, state chip (20px, `chip` fill, dot + `ink-secondary` label), then the title.

Timeline: a 84px mono time column (hidden under `sm`), a rail of `line-strong` segments with ringed step dots and a terminal dot coloured by state, then the event line (source icon, avatar, phrase). Pull request opened events carry a card (title, `+a −d`); Slack messages carry a three-line quote with an inset `line-strong` edge.

Suggested links sit under the timeline, indented to the content column, using the dashed rows from `features/suggestions/` with confirm and dismiss.

Aside: State, People, Started, and Shipped, Closed or Canceled with its time. Then "Linked": one 32px row per thread in the chain, built by `chainLinks` (`chain-links.ts`):

| Subject | Label | Detail |
|---|---|---|
| GitHub pull request or issue | `repo#N` | Open, Merged or Closed |
| GitHub commit | short sha, mono | Branch |
| Linear issue | Key | Last state |
| Slack | `# channel` | N messages |
| Capy session | Session | Running or Finished |

Rows with a URL open it in a new tab.

## Data

| Board | Reads | Writes |
|---|---|---|
| 02c, 02f, 02g | `work.list`, `members.list` | |
| 02d, 02e | `work.get`, `members.list` | `links.decide` |

`BoardState` in `packages/ledger` gained `closed` and `canceled`; `boardOf` in `store/work-headline.ts` maps them from the anchor's lifecycle state.

## Gaps

- The e2e parity boards (`e2e/ledger/paper/02-chain.tsx`, `02a-chains.tsx`) still export the old 02 and 02a boards and need re-exporting from 02c and 02d.
