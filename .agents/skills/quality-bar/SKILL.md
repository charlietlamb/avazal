---
name: quality-bar
description: The bar every Avazal surface must clear before it ships, so nobody ever has a reason to switch back to Slack. Use when building, reviewing or signing off any UI, loading state, editing interaction or Slack-parity feature, or when asked whether something is "good enough", "premium" or "done".
---

# Quality bar

Avazal replaces Slack. A surface is done when a daily Slack user would not notice it is new, except that it feels better. "Close" is a failure: one jump, one off-grid value or one action that only works in Slack sends people back.

Read alongside `design-system`, `no-layout-shift` and `docs/design/premium-audit.md` (current findings and proposed values).

## Craft

- **One system.** Every size, weight, colour, radius, height, icon size, shadow and duration comes from a token in `packages/ui/src/styles/theme.css`. No `text-[Npx]`, `rounded-[Npx]`, `h-[Npx]`, `shadow-[…]`, half-step heights (`h-6.5`, `h-7.5`) or per-element `leading-*` overrides.
- **Text roles, not sizes.** Use the type roles; each one owns size, line height, weight and tracking. Weights are 400, 500 and 600 only. Text colour is an ink token, never opacity.
- **Contrast.** Any text a user must read is at least 4.5:1 on its surface in both themes. `ink-subtle` and `ink-ghost` are decoration only.
- **One edge.** A surface has one outline: a 0.5px edge or a shadow, never both. Dividers are 0.5px; control borders are 1px.
- **One header.** Pane headers share one height, one leading inset and one anatomy (nav, title, actions), wherever the pane sits.
- **One state language.** One hover fill, one selected fill, one open fill, an inset ring for keyboard focus on controls and a fill for menu rows.
- **Reuse.** Shared `Avatar`, `Pill`, `Badge`, `FileChip`, `EmptyState`, `Button` and `IconButton` before new markup. A second recipe for the same job is a bug.

## Fidelity

- **Skeletons are pixel-exact.** Loading is the real component with placeholder data under `SkeletonScope`. Tracked boxes have equal x, y and height before and after load. No logo or spinner is the first paint of a surface that has rows. A warm revisit shows no skeleton.
- **Nothing moves unless the user moved it.** Layout shift across a load is 0.
- **Editing matches Slack.** If Slack lets you do it with a key, a click or a paste, Avazal does the same with the same keys, and the result reads back in Slack.
- **Link-outs are debt.** Every "open in Slack" is a row in the parity ledger (`docs/design/coverage.md`) with frequency, owner and a failing test.

## Proof

Rules without checks drift. For each change:

- A geometry or style assertion in the smallest e2e spec that covers it, in light and dark.
- Loading states: a parity test that compares skeleton and loaded boxes.
- Slack actions: a real-Slack spec that acts in Avazal and reads back from Slack, or the fake when real Slack is unavailable (say so).
- Native look: rerun `apps/desktop/e2e/specs/90-premium-audit.spec.ts` on the Devbox (`node scripts/e2e/mac.ts 90-premium-audit.spec.ts --out design-plans/premium-audit/mac`). It saves a screenshot and a text-style dump per screen; the count of distinct text styles per screen should fall, never rise.
- Screenshots of every changed state go in the PR or report.

## Sign-off questions

Before calling anything done, answer each in writing:

1. Would a Slack power user hit anything here they can do in Slack but not here?
2. Does the loading state match the loaded state to the pixel?
3. Is every value on screen a token, and is it the same token the neighbouring surfaces use?
4. Does it hold at the narrowest pane width, with the longest name and with no data?
5. What test fails if someone breaks this next week?
