# Todo detail · Agent card

[Paper · Avazal 2 → Todo · Detail · round 2](https://app.paper.design/file/01M8KYQZCW7M72CDXTYBSZT7QS/p-30-4), sheets A / A.1 and state grid D, governs the card. The [handoff spec](./todo-agent-assignment-spec.md) still governs the picker and handoff.

Use the Todo pane's existing Agent label and Change control, one `fill-card` surface with a `shadow-frame` hairline, a 24px avatar with the existing fallback, and a 13/20 semibold name. Avatar and name share one profile link. The full name remains accessible when truncated. Role, provider and project can disambiguate the link on hover and for assistive technology; they aren't shown inline. Blank names fall back to the captain snapshot, then the provider name, then “Agent.” Don't show crew size or assignment provenance.

The run row shows the actual state with a glyph and readable label. For delivery, show the delivery state only, with no timestamp. Keep “Working” visible alongside the spinner. Show “PR open” as a state, not a PR number or an implied review action. When a run is linked, “Open run” opens that run, including when it failed. Otherwise show only the state; the card has no Review, Retry or Reply action without a matching route or handler. The row can wrap at narrow widths. Don't show run metadata, history or Activity here.

Unassigned Todos keep “Pick an agent”; read-only Todos don't get editing controls. Links retain visible keyboard focus. No new loading state, request or mutation.

| Surface | Reads | Writes |
| --- | --- | --- |
| Detail Agent card | Existing Todo claim: identity, profile, project, state, delivery state and linked run | None |
| Change / Pick an agent | Existing handoff controls and directory | Unchanged; see handoff spec |
