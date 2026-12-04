# Multi-pane spec

Source: Paper file "Charlie 2", page "Multi-pane" (`p-1A-2`). Chosen boards: **MP1 · 4 panes · nested grid · cards** (`87QD-2`) and **MP2·B · Drag to split · insertion line** (`8C1W-4`). Opening rules: **MP8** thread pane (`8IYE-1`), **MP9** Activity + thread pane (`8JDM-1`), **MP10** right-click (`8JSU-1`), and the **MP8–10 · Opening rules** board (`8NNN-1`). Refinements: **MP11 · Activity · divider · refined edges** (`8PU4-0`) and **MP12 · Drag a pane up to the tabs** (`8Q8N-0`). Supporting boards: MP3 ⌘K to the side, MP4 zoom, MP5 new empty pane, MP6 pane header menu, MP7 narrow switcher. Paper is the source of truth: board first, then this spec, then the code.

Thread navigation is specified on the **Multi-pane · Thread navigation** board in Avazal run (`B5HH-0`).

This spec covers the split grid. The single side pane (thread, profile, file preview without a grid) stays in `side-panes-spec.md`.

Decisions the boards carry:

- Free tiling: the main surface plus up to three panes, laid out as columns that can each be split into a stack.
- Every new pane opened by a click, ⌥Click or menu opens as a new full-height column at the far right. A drag lands where it is dropped.
- The main view is a card in its own column like any pane, so a pane can go left of, right of, above or below it. The main card itself never moves.
- Floating cards 8px apart, 10px radius (avazal premium T2, `VR-1`). The grid sits 8px from the window's right edge and the bottom, so the gaps around the window's corners match and the first tab lines up with the grid's left edge. Every card keeps four equal corners: an unequal clipped corner makes macOS Chromium drop text and image tiles under GPU memory pressure (see `docs/design/experience-correction-validation.md`, 28 October). With panes open, the sidebar sits on the ground rather than joining the main card. Every card has the same 10px radius, concentric with the macOS window corner, so no slot needs a special outer corner. A card has one edge: the 0.5px `--pane-edge`, no ring or shadow. The grid also owns the card edge: `--pane-edge` is `border` and `pane-focused` on the focused card in a split.
- Each pane holds one surface with its own back and forward history.
- Panes belong to the tab. Switching tabs swaps the whole grid; a tab with panes shows `+N`.
- A click navigates where you clicked. Threads are the exception: they open in a pane on the right.
- Right-click on any in-app link offers **Open in new tab** and **Open in new pane** (⌥Click).
- Settings and the calendar never open as panes. The new-tab page is a tab, not a link, so it can't be one either.

## Composition

| Piece | Path | Notes |
|---|---|---|
| Layout model | `apps/web/src/panes/pane-layout.ts` | `PaneLayout { columns[], main? }`, `PaneColumn { id, panes[], size? }`, `Pane { id, href, size? }`; sizes are flex weights. Pure functions: `insertPane`, `movePane`, `removePane`, `evenOut`, `roomFor`, `opensAsPane`. |
| Store | `apps/web/src/panes/pane-store.ts` | One layout per tab, persisted; focus and zoom are per window. `openPane`, `openThreadPane`, `closePane`, `closeOtherPanes`, `toggleZoom`, `showTabPanes`. |
| Grid | `apps/web/src/panes/grid/pane-grid.tsx`, `pane-slot.tsx`, `pane-resizer.tsx`, `use-solo-pane.ts` | Renders main + columns, resizers in the 2px gaps, one card when zoomed or narrow. |
| Frame | `apps/web/src/panes/frame/pane-surface.tsx`, `pane-header.tsx`, `pane-menu.tsx` | Card, header (back, forward, title, menu, close), header drag handle. |
| Drag | `apps/web/src/panes/drag/*` | Landing preview and chip (v3a2 · 13 · G, `9FD9-1`). |
| Opening | `use-open-thread.ts`, `open-elsewhere.tsx`, `link-menu.tsx` | Thread pane, right-click items, the global link menu. |

## Grid (MP1)

| Element | Value |
|---|---|
| Cards | `panel` fill, 6px radius (`rounded-pane`), 1px `border` hairline, 1px outer `#0000004D`. Pane headers are 44px with a 4px top inset and no divider; messages scroll under them without a fade. 2px between cards. |
| Main weight | 1.4 against 1 for each pane (MP1: 460 vs 330). |
| Minimums | Main 360px, pane 280px wide, 160px tall in a stack. |
| Cap | Main plus 3 panes (`MAX_PANES`). At the cap, or when another 280px column can't fit, Open in new pane is disabled and a drag shows "3 panes max" and drops nothing. |
| Focus | Paper "avazal premium", "Active plane · round 2", I · Outline + slight dim (`1M23-1`). The focused card's hairline is a `pane-focused` outline, foreground at 28%, toned down from `ink-faint`. ⌥⌘← / ⌥⌘→ move focus. |
| Resting cards | In a split, every card but the focused one sits under one `pane-rest` layer: `background` at 10% over the whole card, a New tab photo included, with no pointer events. It fades in over `enter` and out over `exit` on `--ease-out`, and switches at once with reduced motion. A single pane never dims. Body text through it: about 9:1 dark, 9:1 light. |
| Resizers | Paper "Multi-pane · resize handle", board RH, option H3 (`9OLN-0`). Nothing at rest. On hover or keyboard focus a full-length 1px `border-subtle` hairline marks the seam (150ms fade) and a 4 × 24 `ink-muted` nub sits where the pointer crosses it, kept 16px from either end; focus without a pointer centres it. While dragging the nub grows to 32px in `brand-text` (100ms ease-out). Stacked panes use the same nub turned sideways. The hit area stays 14px; double-click evens out, arrow keys nudge 32px. |
| Close | The panes left in a column, and the columns left in the grid, scale back up to fill the space. |
| Zoom (MP4) | ⌘⇧↵ fills the grid with the focused pane. Its header gains a "2 of 3" pane picker and "Restore ⌘⇧↵" before the pane menu (v3a2 · 10, `9EAR-1`). |
| Narrow (MP7) | Below 1180px, or whenever the open columns no longer fit side by side, one pane shows at a time; the same header picker switches panes. |

## Opening

| Action | Result | Board |
|---|---|---|
| Click a link (channel, DM, email, event, person) | Navigates the pane it was clicked in. | MP10 |
| View thread, the reply count, `T` on a focused message | Opens a contextual pane beside the source card or reuses that card’s contextual thread. If the layout is full, open the thread inside the source card rather than replacing an independent pane. | MP8 · Thread navigation |
| Leave a channel or DM with a contextual thread open | Navigate in the same tab and hide the thread. Returning via history or the sidebar restores its reading position and draft. Closing the pane explicitly prevents restoration. | Thread navigation |
| Keep open (thread pane menu) | Makes a contextual thread independent in place. Independent panes, including manually split or dragged panes, stay put when the source card navigates. | Thread navigation |
| Thread in the Activity preview | Same thread pane; Activity keeps its list and preview. | MP9 |
| Canvas comments (the toolbar button, a block's marker or Add comment) | Opens the comments in their own pane at the far right, `?comments=` on the canvas link, reused like the thread pane. Its header carries the pane menu and close; Esc closes it. New comment shows only the composer, no quote of the block. Without a grid the comments stay in the canvas card's side pane. | MP8 |
| Right-click a link | Open in new tab, Open in new pane. Text fields, the tab strip and rows with their own menus keep theirs. | MP10 |
| ⌥Click a sidebar or tab-strip link | Opens a new pane at the far right. | MP10 |
| Drag a tab, sidebar link or pane header into the grid | Landing preview (v3a2 · 13 · G, `9FD9-1`, replaces option E's short pill): a frosted card (`primary` at 10%, 1px `primary` inset ring, medium backdrop blur, pane radius) over the exact box the card will take once dropped, worked out from the layout after the drop. On release the preview crossfades into that card where it already sits (100ms out, 150ms in) while the cards beside it slide and clip to their new sizes over 200ms on `ease-emphasised`. Every pointer-driven grid change uses the same motion (`pane-motion.ts`, a view transition): an opened card fades in from 97% scale, a closed card fades out to 97% beneath the cards that fill its space, and a dropped card moves with them. Keyboard changes (⌘W, zoom) stay instant. A press during the motion skips it, so new input always wins. With reduced motion, pointer-driven changes use shorter opacity-only fades where needed; keyboard changes remain instant. See [the motion spec](motion-spec.md#reduced-motion-and-keyboard). The preview fades in when it appears, and it glides between targets over 150ms on the same curve. Outside any target the chip follows the pointer and explains why nothing can drop. A pane dragged by its header dims to 40% in place, and hover states underneath stay still while dragging. Every card, the main one included, has the same zones: top and bottom quarter stack above or below it, left and right half add a column on that side; 32px past the outer cards adds an edge column. With no width for another column, only stack splits are offered. Esc cancels. A background tab **moves**: its tab closes. The tab on screen is copied, since the grid belongs to it. The tab menu reads "Move to a new pane" for background tabs. | MP2·B |
| Drag a pane header onto the tab strip | A 120px ghost tab after the last tab, in the same frosted style; letting go closes the pane and opens it as its own tab. The pane menu's **Move to new tab** does the same. | MP12 |
| ⌘W | Closes the focused split pane; closes the tab only when the main view has focus. | MP6 |
| ⌘[ / ⌘] | Back and forward in the focused pane's own history. | MP6 |
| Settings, Calendar | Never a pane: not draggable into the grid, Open in new pane disabled, ⌥Click navigates normally. | Rules |

## Surfaces in a pane

| Surface | In a pane |
|---|---|
| Conversation | Full conversation with its own composer; threads go to the thread pane. Its conversation bar is the pane header (back/forward, drag handle, pane menu, close), so there is one title row, not two. Slim header (Paper page "Multi-pane · slim pane headers", **SH2 · Tab lives in the title**, `9NLC-1`): on every card in the grid, the main card included, the bar is 44px (avazal premium T2, `VR-1`: every card header lines up with the conversation header) with a `border` hairline under it, there is no source mark, and the tab row folds into the title as `name / Messages ▾`. The switcher is a 24px `alpha-4` chip, 13/16 medium `ink-secondary`, and opens a checkbox menu listing every tab with its icon. Tab actions (Back to Todo, document controls) sit before the pane controls. Bookmarks sit in their own 36px strip under the bar. A conversation outside the grid keeps its 44px bar and 36px tab row. |
| New tab | Search and greeting are centered in the pane, with no pane header or recent cards. The optional photo belongs to that pane. |
| Thread | The thread body under the pane header, no second header. |
| Activity | List only, under one header row like every home screen (back/forward, title, pane menu, close). A row opens the conversation inside that pane. In the main view Activity keeps its list + preview with a draggable divider: list 240–560px, 340px default, width remembered and kept as the window resizes (MP11). |
| Threads, Later, Drafts, Huddles | Their home header is the pane header, as with Activity. |
| Inbox, files, objects | As in the main view, at the pane's width, under the pane header. An email opened in a pane replaces the list in that pane (back returns to it) and never touches the tab bar. |

## Mail tabs in the main view

Opening an email from the Inbox, or another email from the reader's list, navigates the same tab; it does not add one. Esc or the back row turns that tab back into the list it came from. ⌘W closes the tab.

Open question, not built: whether a pane showing an email should follow the selection in a mail list beside it (a linked reader). For now each pane navigates on its own.

## Pane header menu (MP6)

Built: Split right (a new column just right of the card) and Split down (a new card under it), both opening the same place; the tab right-click menu has them too, splitting beside the main view. Zoom pane / Restore layout (⌘⇧↵), Even out sizes, Open in main view, Move to new tab, Close pane, Close other panes. Every pane header shows the same pane glyph for this menu.

## Data

| Piece | Reads | Writes |
|---|---|---|
| Layout | Local storage (per tab, keyed by tab id). | Local storage. No server state. |
| Pane surfaces | The same routes as the surface in the main view; each pane has its own router and search params. | As the surface. |

## Gaps

- MP6 draws ⌘\\ and ⌘⇧\\ for Split right and Split down, but ⌘\\ already toggles the side pane, so the splits are menu-only. Save layout… is not built.
- MP3 (⌘K open to the side) and MP5 (new empty pane) are not built; right-click and ⌥Click cover opening to the side.
- The same conversation open in two panes shares its draft and read state.

## Verification

`apps/web/e2e/specs/50-split-panes.spec.ts` covers new panes on the right, the slim conversation header and its tab switcher, drag to split, the pane cap, resizing, narrow windows, the thread pane and its reuse, Activity with a thread pane, the Activity divider and its remembered width, dragging a pane to the tab strip, right-click opening and per-tab panes. Unit tests in `apps/web/src/panes/*.test.ts` cover the layout model and `opensAsPane`.
