## Summary
Make the Todo Message field searchable across every Slack channel the requesting user can access, including accessible channels not imported into Avazal. Pasting Slack permalinks remains supported, including bare reply links.

The shared combobox supports keyboard selection, 180 ms debounce, bounded pagination, caching, and loading/empty/retry states. Results include authoritative author profiles, channel, time, and snippets. Search and reference caches are isolated by workspace and Slack identity; delayed searches and selection confirmations cannot cross into a newer editor or identity.

Inline editors retain focus and the query during attachment validation, prevent duplicate selections, and keep permission errors and retry available without changing the saved field on rejection. Escape still cancels pending selection.

Saved references revalidate Slack access before selection and before rendering detail or hover previews, including for imported messages. Cached content stays hidden while authorization is fetching, paused/offline, rejected, or unavailable. Document listings recheck credentials before confirmation reuse, await stale source checks, and discard confirmations on definitive revocation without treating transient provider failures as revocation.

New-item drafts keep the same mounted directory provider while list members load or disappear, retaining the typed title, attached message and dialog identity. Parent-directory members retain precedence.

No database migration or new local index is needed: cross-channel search uses Slack's permission-scoped search index. Picker queries are bounded to five 20-result pages. Existing general chat search stays local-first; shared-dropdown and Todo completion/windowing fixes are preserved.

