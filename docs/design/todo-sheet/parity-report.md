# Todo sheet parity report

macOS (Namespace Devbox, San Francisco), Chromium at 1184 × 796, DPR 2, run 4 November 2026 on the commit that landed the sheet. Command: `node scripts/e2e/mac.ts --grep "" --command "cd apps/web && bash e2e/todo-sheet/run.sh" --results apps/web/test-results/todo-sheet`. Each board is compared three ways against the exports in this folder: every `design:todo-*` box within 1px, paint and spacing styles (colours resolved from the live tokens, borders, radii, shadows, opacity, padding, gap) for equality, and pixels against `2x/` after flattening the transparent export onto the theme's `panel`.

| Board | Boxes within 1px | Styles equal | Pixels differing outside text | Pixels differing inside text |
|---|---|---|---|---|
| t1-default-dark | 170/174 | 554/554 | 2301 (0.07%) | 24709 (3.83%) |
| t1-default-light | 170/174 | 554/554 | 2340 (0.07%) | 26262 (4.07%) |
| t2-selected-dark | 119/142 | 424/425 | 4477 (0.15%) | 48201 (6.34%) |
| t2-selected-light | 119/142 | 424/425 | 4231 (0.14%) | 50195 (6.60%) |
| t3-editing-dark | 170/174 | 558/559 | 4804 (0.16%) | 33502 (4.79%) |
| t3-editing-light | 170/174 | 558/559 | 6579 (0.21%) | 39712 (5.67%) |
| t4-grouped-dark | 107/110 | 359/359 | 2396 (0.07%) | 15773 (3.88%) |
| t4-grouped-light | 107/110 | 359/359 | 2404 (0.07%) | 16488 (4.05%) |
| t5-loading-dark | 110/114 | 257/257 | 1230 (0.03%) | 1518 (4.48%) |
| t5-loading-light | 110/114 | 257/257 | 1224 (0.03%) | 1504 (4.44%) |
| t6-empty-dark | 6/9 | 26/26 | 2596 (0.07%) | 2210 (4.37%) |
| t6-empty-light | 6/9 | 26/26 | 2589 (0.07%) | 2201 (4.35%) |
| t8-completed-dark | 158/161 | 466/467 | 4700 (0.15%) | 40524 (5.64%) |
| t8-completed-light | 158/161 | 466/467 | 4488 (0.15%) | 40823 (5.68%) |
| t9-just-done-dark | 170/174 | 555/556 | 6260 (0.20%) | 25778 (3.93%) |
| t9-just-done-light | 170/174 | 555/556 | 16964 (0.54%) | 27052 (4.12%) |
| t10-all-done-dark | 117/121 | 375/375 | 1936 (0.06%) | 13553 (3.36%) |
| t10-all-done-light | 117/121 | 375/375 | 1933 (0.06%) | 12557 (3.11%) |
| t11-search-dark | 51/54 | 181/181 | 2400 (0.07%) | 7219 (3.40%) |
| t11-search-light | 51/54 | 181/181 | 2371 (0.07%) | 7507 (3.54%) |

## What still differs, and why

- **Text width (every board, 1–3 boxes each).** The Search box, Filter, Sort and Group tools, the +N chip and some `#channel` pills hug their text. Paper rounds each text run to whole pixels (Filter 68px, Sort 63px); Chrome keeps the fraction (67.55, 62.22), so the toolbar sits 1.8px further right. Same font, same size and weight; nothing to change in code.
- **Text pixels (3–7%).** Antialiasing and subpixel placement differ between Paper's renderer and Chrome even with the same SF font. On Linux, where SF isn't available, this is 10–13%.
- **Pane divider (T2, T8).** The app's side panes share one resizable divider (`side-panes-spec.md`), a 1px `border-subtle` line that takes 1px from the body. The pane keeps a transparent 1px border so its content lands exactly where the board's does (805–1184), but the body is 803px, not 804. Lanes at the pane's edge sit 1px left (Due at 647 vs 648) and the divider is `border-subtle`, not `border`.
- **Comment avatars (T2, T8).** Comments render through the shared chat `Message` parts; their 24px avatars carry no `design:todo-avatar` key, so they count as missing boxes. Geometry is drawn the same.
- **Composer (T2, T8).** The shared chat composer is 88px, 2px shorter than the drawn 90px.
- **Title editor shadow (T3) and done toast (T9).** Both use shared tokens: `shadow-dropdown` (adds a faint inset edge, 50% drop in dark) and the panel toast frame (0.5px inset ring, lighter drop in light). T9 light's 0.54% outside text is that toast shadow.
- **Loading +N (T5).** Before a list loads its fields are unknown, so the header shows the four usual lanes without a +N chip.
- **Hairline borders on the open check.** Paper draws a 1.5px border; Chrome floors 1.5px borders to 1px, so the check uses a 1.5px inset ring that paints the same 3 device pixels. The harness counts that as equal.

Elements found in the app but absent from a board (for example rows below the fold) are listed in each board's JSON in `apps/web/test-results/todo-sheet/` and aren't counted.
