# Todo sheet references

Exports of Paper "Charlie 2", page "Todo sheet", taken 4 November 2026. Paper only runs on Charlie's Mac, so these stand in for it on cloud and Devbox runs. Spec: `../todo-sheet-spec.md`.

| File | What it is |
|---|---|
| `<board>-<theme>.png` | The whole board at 1x. T1–T6 and T8–T11 include the app shell. |
| `<board>-<theme>.jsx.txt` | `get_jsx` output. For T1–T6 and T8–T11 this is the 1184 × 796 sheet only: the shell is unchanged and comes from the compact boards. T0, T7, T12 and T13 are the whole board. |
| `<board>-<theme>.computed.json.txt` | `get_computed_styles` for every node in that JSX, keyed by the `id` in the JSX. |
| `<board>-<theme>.boxes.json.txt` | Every `design:todo-*` layer as `{ key, index, box, styles }`. Boxes are relative to the sheet, which sits under the 80px channel header. Not exported for T0, T7, T12 or T13. |
| `2x/<board>-<theme>@2x.png` | The sheet alone at 2x, for pixel comparison at DPR 2. |
| `parity-report.md` | The macOS comparison of the built sheet against these exports, per board, and why each remaining difference exists. Rerun with `bun run --cwd apps/web todo-sheet:parity`. |
| `source/*.ts.txt` | The generators that drew the boards, with the exact row data. Use them as the fixture. Not part of the build. |

Files end in `.txt` so the repo's linters skip them. Colour tokens appear as `var(--color-<name>)` (light) and `var(--color-<name>-dark)`: map them to `packages/ui/src/styles/theme.css`.

Text is San Francisco (`system-ui`) on macOS, so only a macOS run can match text pixels.
