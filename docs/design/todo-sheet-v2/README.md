# Todo sheet v2 references

Exports of the Paper file "Avazal · Todo sheet v2" (`01M6NKPB4JKBNWV9VSPCA7PXBG`; Paper may show it as "Avazal"), page "Round 6 · Bordered table states", taken 5 November 2026. Paper only runs on Charlie's Mac, so these stand in for it. Spec: `../todo-sheet-v2-spec.md`.

| File | What it is |
|---|---|
| `2x/NN-*@2x.png` | The 48 numbered states at 2x. Each is 1176 × 620: the main area under the 42px channel header, without the sidebar. |
| `2x/cell-values*@2x.png` | The 15 cell value cases, dark and light. |
| `2x/light-*@2x.png` | Six light versions. |
| `2x/full-app-*@2x.png` | The table in the full app frame. The frame is approximate; the real shell wins. |
| `2x/00-all-states@2x.png` | The state index and what isn't drawn. |
| `*.jsx.txt` | `get_jsx` for three boards. |
| `source/*.ts.txt` | The generators that drew every board, with exact sizes and row data. Not part of the build. |
| `slack/*.png` | Real Slack in the dev workspace, for behaviour. |
| `boards.txt` | Every exported board name. |

Files end in `.txt` so linters skip them. Boards use hex values taken from the design tokens: map each back to `packages/ui/src/styles/theme.css` and never paste hex into code. Text on the boards is Geist; the build keeps the app's own font, so glyph pixels can differ while boxes, spacing and colour must match.
