# Native application typography

Source: Paper Charlie 2 → Avazal run → `00 · Approved native typography · app-wide` (`2EPT-0`). This revision supersedes sans font-family values on previous application boards; their role sizes, weights, line heights, spacing and colours remain unchanged.

- `--font-system` is the native platform stack: `-apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif`. Both `--font-sans` and `--font-heading` resolve to it. macOS renders San Francisco.
- Shell, chat, mail, calendar, preferences, dialogs and authentication inherit the same family. Composers need no local override.
- Editor and placeholder: 14px / 20px regular. Message text: 14px / 20px (compact Option B, `conversation-spec.md`). Navigation: 13px / 20px. Pills and captions: 12px / 16px. Find the full type scale in [theme.css](../../packages/ui/src/styles/theme.css). Add new custom text sizes to the [merge configuration](../../packages/ui/src/lib/utils.ts) so `cn` distinguishes sizes from color classes.
- Simplified email bodies inherit the application family across the iframe boundary. Original HTML email preserves sender typography.
- Code retains Geist Mono; marketing headlines retain Inter. The application no longer downloads or preloads Geist sans.

## Choosing a role

Use a paired size and line-height token from the scale; if a surface uses a different line height, use the spacing scale. No arbitrary pixel text sizes, weights or tracking. The custom weight and tracking tokens keep controls and headings adjustable in one place.

Use `text-heading` (23/28 semibold with heading tracking) for a standalone title such as an invitation; use `text-page` (20/28 semibold) for settings. Use `text-title` (15/20) for subheadings and pane titles, `text-label` (13/20) for small titles and controls, and `text-xs` (12/16) for measured evidence, metadata and mono values. Follow the [mail reader](mail-spec.md#m1--thread) for the reading scale and subject header rather than applying chat body sizes to mail. Very small text tokens are for specific existing roles such as the initials on compact tiles, key stamps and badges, not copy people need to read.

## Approved message comparison — 28 October 2026

Charlie selected **04 · Messages · baseline native 15** on Charlie 2 → avazal chat (`2EQO-0`): https://app.paper.design/file/01M5MVWX9965G95805FF0ZCJZP/p-J-0.

This confirmed the native font, 700-weight sender names and unconstrained message width. The message body is 14px / 20px: Charlie confirmed this as canonical on 8 November 2026, replacing the 15px / 22px on that board. Variants 05–07 (600-weight names, compact text or capped prose width) are explorations, not implementation requirements. Preserve the approved 14px / 20px composer and omit its @ toolbar button.

The font values shipped in `f3b1a2b8`, but archive checks alone did not establish visual parity. A same-content Electron comparison subsequently found layout differences: continued messages now have no bottom padding before the next row’s 2px top inset, thread summaries are 24px high, and populated channels omit the large channel introduction. Empty channels retain their introduction; DM introductions are unchanged.

The `paper` dev scene repeats the approved message copy, grouping, thread summary, file pills and reactions. `approved-message-layout.spec.ts` verifies the 50px first continued row, 24px thread summary, native message size/weight, and populated/empty channel states in light and dark mode. Hidden Electron captures use a 1440×900 viewport at 2× density; compare reference captures at the same density. Different avatars, content and available provider tabs are not pixel-parity evidence.

## Data

| Surface | Reads / writes |
|---|---|
| Typography | No API; shared CSS tokens and existing UI content. |
| Simplified email | Existing email content; the reader passes the computed application font into the isolated document. |

Validation: headless light/dark checks across chat, mail, calendar, preferences and sign-in; existing composer interactions; email document and corpus tests. Evidence in `design-plans/app-system-font/`.
