# Todo detail · Agent card

[Paper · Charlie 2 → Avazal run → Todo detail · Agent card](https://app.paper.design/file/01M5MVWX9965G95805FF0ZCJZP/p-2D-0) specifies the card only. The separate handoff board and the [handoff spec](./todo-agent-assignment-spec.md) still govern the picker and handoff.

Use the Todo pane's existing Agent label and Change control, one `fill-card` surface with a `shadow-frame` hairline, a 24px avatar with the existing fallback, and a 13/20 semibold name. Avatar and name share one profile link. Keep Captain or Identity visible beside the name, even when the name truncates. Blank names fall back to the captain snapshot, then the provider name, then “Agent.”

The quiet state chip keeps the current state and delivery vocabulary, including the visible “Working” label alongside the spinner. Color marks attention and failure without replacing the label. Show provider, crew count and project only when available; skip the provider when it repeats the name, and don't repeat the captain's name or avatar. Keep assignment provenance below that context. A long project or attribution can truncate with its full value available on hover. Status takes its own line if it cannot fit beside a legible identity.

A separate, hairline-divided action row shows Open run with an arrow when a run is linked and History when present. If neither is available, omit the footer. A linked failed run is still openable. Unassigned Todos keep the existing Pick an agent control; read-only Todos don't get an editing action. There is no new loading state, request, or mutation. Card actions use visible keyboard focus without changing tab order or picker behavior.

| Surface | Reads | Writes |
| --- | --- | --- |
| Detail Agent card | Existing Todo claim: identity, profile, state, target, provenance, linked run and history | None |
| Change / Pick an agent | Existing handoff controls and directory | Unchanged; see handoff spec |
