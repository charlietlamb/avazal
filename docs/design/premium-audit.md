# Avazal premium audit

Status: findings for review with Charlie. Nothing here is built yet. Paper file: charlie → "avazal premium".

The goal is not "looks nice". It is: **a Slack user never has a moment where switching back would be easier.** Premium is the sum of three things, and we are short on all three:

1. **Craft:** every value on screen comes from one small system, so nothing reads as "slightly off".
2. **Fidelity:** what loads, moves and edits behaves exactly like the finished thing and exactly like Slack.
3. **Proof:** each rule has a check, so it stays true after the next fifty PRs.

The enforceable version of these rules is the `quality-bar` skill (`.agents/skills/quality-bar/SKILL.md`).

## Evidence

Native macOS captures from the Electron app on the Namespace Devbox (`apps/desktop/e2e/specs/90-premium-audit.spec.ts`, 1440×900 at 2×, Electron 45). The spec also dumps every visible text style per screen; rerun it with `node scripts/e2e/mac.ts 90-premium-audit.spec.ts --out design-plans/premium-audit/mac`.

| | |
|---|---|
| ![Channel, dark](premium-audit/02-chat-design-dark.png) | ![Channel, light](premium-audit/01-chat-general-light.png) |
| ![Thread pane](premium-audit/03-chat-thread-pane-dark.png) | ![Profile + thread](premium-audit/04-chat-profile-pane-light.png) |
| ![Mail inbox](premium-audit/07-mail-inbox-dark.png) | ![Calendar](premium-audit/09-calendar-light.png) |
| ![Settings](premium-audit/10-settings-dark.png) | ![Cmd K](premium-audit/06-cmdk-dark.png) |

References compared: Devin, Linear, Cursor, Capy, Mintlify, Codex (Charlie 2 → references), plus Linear's redesign write-up and Apple's SF tracking table.

## Verdict on the text

The text is **not blurry**. Font smoothing, the Electron window (no `transparent`, no `vibrancy`) and zoom are all correct, and the font is SF. It looks less crisp than Linear, Codex or Devin for four measurable reasons: too many styles, no per-size tracking, a flat weight ramp, and muddy greys.

| Measured on the Mac | Avazal | Linear / Codex / Devin |
|---|---|---|
| Distinct text styles on one channel screen | **41** (8 sizes, 3 weights, 13 colours) | roughly 12–15 |
| Font sizes on the channel screen | 5.4, 7, 9, 10, 11, 12, 13, 14 | 11, 12, 13, 15 |
| Letter spacing at 13–14px | `normal` everywhere | tightened per size (SF: about −0.006em at 13px, −0.011em at 14px) |
| Weight system | chat 400/500/600, **mail 400/450/500/560/600** | one ramp |
| Sidebar channel names | 13px 500 in `#a0a0a1` (muted grey) | 13px 450–500 near-ink, unread at full ink |
| Body vs secondary ink (dark) | `#d4d4d6` vs `#c9c9cb`: indistinguishable | clearly separate steps |
| Faint ink (dark) on panel `#141415` | `#797979`: 4.2:1, below AA; used 269 times | ≥ 4.5:1 |

### T1. One type ramp, with tracking baked in
- **Now:** 18 named sizes plus 31 `text-[Npx]` (`theme.css:230-249`); 259 hand-set `leading-4` overrides; `--tracking-control: 0em` (`theme.css:225`).
- **Proposed:** six text roles, each owning size, line height, weight and tracking:

| Role | Size / line | Weight | Tracking |
|---|---|---|---|
| caption | 11 / 14 | 500 | +0.005em |
| meta | 12 / 16 | 400 | 0 |
| ui | 13 / 18 | 500 | −0.006em |
| body | 14 / 20 | 400 | −0.011em |
| title | 15 / 20 | 600 | −0.014em |
| heading | 20 / 28 | 600 | −0.02em |

  Delete `text-[Npx]`, `leading-*` overrides and the 7, 9 and 10px sizes (avatar initials scale from the avatar, not the type ramp). Lint against new arbitrary sizes.

### T2. One weight ramp across chat and mail
- **Now:** `font-medium` ×294, `font-semibold` ×71, `font-bold` ×9; mail uses 450/560, chat uses 500/600; sidebar unread is 700.
- **Proposed:** 400 body, 500 labels, 600 titles and sender names; nothing at 700; mail uses the same ramp. Unread is ink colour plus 500, not bold.

### T3. Ink ramp with real steps
- **Now (dark):** ink `#f5f5f5`, body `#d4d4d6`, secondary `#c9c9cb`, muted `#a0a0a1`, faint `#797979`, subtle `#6a6a6c`. Body and secondary are 1.3 contrast points apart; faint and subtle fail AA but carry real text.
- **Proposed (dark):** ink `#ececee`, body `#d9d9db`, secondary `#b4b4b7`, muted `#9a9a9f`, faint `#8a8a8d` (5.3:1). Subtle becomes decoration only. Light: faint `#74747c` (4.6:1); subtle and ghost are never text.
- Sidebar names move from muted to secondary; unread goes to ink.

### T4. Colour in text is meaning, once
- Mentions currently use three treatments in one line (blue person chip, blue channel chip, amber group chip; `01-chat-general-light`). Proposed: one mention style with the amber attention fill reserved for mentions of *you*.
- The brand blue `#1200FF` on rail badges and the calendar's "today" dot is the most saturated thing on screen. Charlie decided brand blue stays (premium polish, 8 Nov); the question is only where it is used. Proposal: neutral count badges (ink on chip), brand only for the primary action.

## Panes and layout

What the captures show: the shell is the right idea (dim ground, one inset card, hairlines), but the numbers don't agree with each other, and the layout breaks down when you open more than one pane.

### P1. One header height and one left edge
- **Now:** five header heights (32, 36, 40, 44+4 and 48px) and left insets of 24, 16, 10, 8 and 6px (`header-bar-styles.ts:3-15`, `pane-header.tsx:14-19`). The same chat header is 40px in the main card and 36px with different chrome in a split (`03-chat-thread-pane-dark`). The Profile header has no back/forward, unlike the Thread header beside it (`04-chat-profile-pane-light`).
- **Proposed:** `--header-h: 44px` for every pane header, a 16px leading inset, a 12px trailing inset, the same nav/title/actions anatomy in every pane, and the same separator rule (0.5px, or none) on all of them.

### P2. Stacked chrome
- **Now:** tab strip (40) + channel header (44) + tabs (36) + bookmarks (36) ≈ 156px before the first message (`02-chat-design-dark`). Linear and Codex spend about 44–52px.
- **Proposed:** merge channel tabs and bookmarks into one 36px row, and fold the tab strip into the header row when only one tab is open (`useTabBarHidden` exists).

### P3. Panes squeeze the conversation
- **Now:** opening a profile next to a thread leaves the channel at about 340px with "# de…" and "Mes…" truncated (`04-chat-profile-pane-light`). Profile and thread open as two side panes.
- **Proposed:** the main conversation has a hard 480px minimum; profile replaces the thread in the same side pane (the e2e contract already says they share one pane, and only covers opening from inside the thread); a third pane opens only on an explicit split.

### P4. One edge per surface
- **Now:** a lone panel gets a 0.5px edge **and** a 1px black ring (`PANEL_SURFACE` + `PANEL_ALONE` → `--panel-shadow: 0 0 0 1px rgb(0 0 0/30%)`, `app-sidebar-style.ts:4-7`, `theme.css:814`); the active tab gets `shadow-panel` plus `ring-1` (`tabs-styles.ts:46`).
- **Proposed:** in dark, the 0.5px edge only; elevation comes from the surface step. In light, edge plus one 1px-blur shadow.

### P5. Gutters, radius and window chrome
- **Now:** 4px outer inset, 2px gap between cards (`pane-layout.ts:320`), 6px card radius inside a 10px window corner; traffic lights at y=15 centre about 2px below the 40px strip's centreline (`window.ts:47`).
- **Proposed:** 8px inset and gap, 10px card radius (concentric with the macOS corner), traffic lights re-centred and checked in a native capture.

### P6. Tabs
- **Now:** fixed tiles that clip titles mid-letter ("Notificati", "Setting", "Calend"; `09-calendar-light`, `10-settings-dark`).
- **Proposed:** tabs hug their content up to a max, with a fade-out instead of a hard clip, and favicon-only once they get narrow.

### P7. Surfaces that don't look like the rest
- The profile hero is a 320×320 solid-colour block with one letter (`04-chat-profile-pane-light`). Proposal: 72px avatar, name and role, as in Linear and Attio.
- The image attachment in `#design` renders as an empty 450×280 box (`02-chat-design-dark`). This is either a fixture without an image or a broken-image state; both need a designed placeholder.
- The calendar empty state uses a light isometric illustration that matches nothing else (`09-calendar-light`). Use the shared `EmptyState` glyph.
- Cmd K lists Notifications under both Recent and Go to (`06-cmdk-dark`).

## Inconsistencies

Counted in `apps/web/src` and `packages/ui/src`, excluding tests, fixtures and dev routes.

| Area | Now | Proposed |
|---|---|---|
| Control heights | 10 heights incl. 22, 26, 30, 34px (`h-5.5`, `h-6.5`, `h-7.5`, `h-8.5`) | 24 / 28 / 32 / 36 |
| Button sizes | 9 (`button-variants.ts:36-47`), three of them 28px | 4, one radius each |
| Radii | 14 tokens, `tile` = `xs` = 4px, plus `rounded-[3/5/10px]` | 4, 6, 8, 10, 12, 14, full |
| Icon sizes | 7, incl. 13 and 15px; Phosphor regular + bold ×59 next to custom strokes of 1 to 2.5 | 12 / 14 / 16 / 20; one weight; one registry |
| Hover fills | 10 recipes (`alpha-4`, `alpha-8`, `selected`, `menu-selected`, `chip`…) | hover, selected, open: one each |
| Focus | 3 languages (4px halo, inset ring, fill) | inset ring for controls, fill for menu rows |
| Hairlines | 89 × 1px inset rings vs 74 × 0.5px | 0.5px dividers, 1px controls only |
| Shadows | 20+ tokens | 4 roles: popover, palette, toast, dialog |
| Avatars | 9 shared sizes + 11 app avatar components | one `Avatar`, 5 sizes |
| Chips and pills | ~10 bespoke recipes beside `Pill`, `Badge`, `FileChip` | the three shared ones |
| Raw `<button>` | 165 across 144 files | `Button` / `IconButton` |
| Motion | `duration-100/150/200/250/300`, 5 easings | the premium-polish durations |
| Press feedback | only the mail buttons scale on press | all buttons, or none |

Every row is the same disease: nothing stops a new value being added. The fix is to delete the alternatives and add a lint, not to tidy by hand.

## Fidelity: skeletons

The no-layout-shift skill already says a skeleton is the real layout. Mail obeys it and has pixel tests (`11-skeleton-parity.spec.ts`). Chat, the surface people live in, does not:

| Surface | Now | Gap |
|---|---|---|
| Message stream, thread pane | centred 64px logo (`message-loading.tsx`) | not rows at all; everything moves on load |
| Conversation | real header + hard-coded `h-8` for the tab strip | stream and composer blank |
| Sidebar | bespoke tree, fixed bar widths (`sidebar-placeholder.tsx`) | not the real row |
| Canvas | separate tree; 34px heading bar vs 32/24px real headings | heights wrong |
| `skeleton-rows` gradient | hard-codes 56px rows to match `ESTIMATED_ROW_PX` | kept in sync by hand |

Only mail and documents have geometry tests. Chat specs only assert that skeletons disappear.

**Proposed:** every loading state is the real component fed placeholder data under `SkeletonScope`; a shared `expectSkeletonParity` helper boxes tracked elements before and after load and requires equal x, y and height; the chat stream, thread, sidebar, canvas, files, search and profile each get one.

## Fidelity: Slack parity

Ranked by how often a daily Slack user hits it. Full list in `docs/plans/slack-parity.md`.

1. **No formatting toolbar in the composer.** Shortcuts exist; the visible bold, italic, list and code buttons don't.
2. **Rich paste.** Pasting from Docs, Notion or Slack loses formatting and lists (`use-composer-editor.ts:369`).
3. **Marking a thread read doesn't sync to Slack** (`slack-parity.md:178`): Slack keeps nagging, so people go back.
4. **Drafts and scheduled messages are one-way.** Slack drafts never appear; Slack-scheduled messages are missing; editing a scheduled message recreates it.
5. **Canvases in a channel are read-only**, with "This canvas isn't available here" as the fallback. Co-editing is the next PR in `canvas-live-sync.md`.
6. **Lists:** no reorder, multi-select, subtasks or board view; row order is API order, not Slack's.
7. **Huddles, workflows, `/remind`, channel tabs** link out to Slack.
8. **Up-arrow to edit** exists, but only unit tests cover it.

**Proposed:** a switch-back ledger in `docs/design/coverage.md`: each Slack action has a row with frequency, status, the Avazal keys, and a real-Slack test that performs the action in Avazal and reads it back from Slack. Every "open in Slack ↗" is a ledger row with an owner, not a feature.

## Proposed order

1. **Type and ink tokens (T1–T3).** Biggest visible change, token-only, about a day. Paper board first.
2. **Header, gutter, edge and pane minimum (P1, P3–P5).** Shell feel.
3. **Chat skeletons + parity helper.** The first-paint experience.
4. **Inconsistency sweep with lint guards** (heights, radii, icons, states), one category per PR.
5. **Parity ledger and the top four parity gaps.**
6. **Chrome reduction and tabs (P2, P6)**, which need design decisions.

## Decisions for Charlie

- Is the type ramp above right, or should we try Inter Display for headings and Inter for UI so web and Windows match the Mac?
- Pane headers: 44px everywhere?
- Can brand blue leave the count badges?
- Merge channel tabs and bookmarks into one row?
- Profile hero: small avatar card, or keep the large block?
