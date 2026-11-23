Makes the Todo tab read as a proper grid table instead of a list, following Paper "avazal premium" → "Todo · table · round 2" (T1 grid, T2 grouped).

- Column headers get a 12px field-type glyph before each name (assignee, date, priority, message, text…), shared with the New item pills via one `FieldIcon`.
- Every lane after the title, plus the actions lane, has a 1px `soft` rule in the header and every row, so columns line up as a grid.
- Header is 32px on `panel` with a `border` rule (no more soft fill); rows are 36px; group bands are 32px.
- `todo-sheet-v2-spec.md` and the e2e layout geometry updated to match.

## Verification
- `bunx ultracite check`, typecheck, knip, `bun run test` pass.
- `e2e/todo-sheet` parity suite: 23/23 pass, no layout mismatches at the new geometry (pixel diffs vs the old round-6 PNGs are informational).

![Todo grid table, dark](https://api.hoplite.sh/api/attachments/6dffb110e4cb4d53a47b1b094c20f8f0?w=1176&h=586)
![Todo grid table grouped by priority, dark](https://api.hoplite.sh/api/attachments/ce98d0e662394e1eab8f77dec0e62513?w=1176&h=586)
![Todo grid table, light](https://api.hoplite.sh/api/attachments/f54ea49ccac141d5bfc760fe40c62ba1?w=1176&h=586)
