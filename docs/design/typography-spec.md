# Native application typography

Source: Paper Charlie 2 → Avazal run → `00 · Approved native typography · app-wide` (`2EPT-0`). This revision supersedes sans font-family values on previous application boards; their role sizes, weights, line heights, spacing and colours remain unchanged.

- `--font-system` is the native platform stack: `-apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif`. Both `--font-sans` and `--font-heading` resolve to it. macOS renders San Francisco.
- Shell, chat, mail, calendar, preferences, dialogs and authentication inherit the same family. Composers need no local override.
- Editor and placeholder: 14px / 20px regular. Message text: 15px / 22px. Navigation: 13px / 20px. Pills and captions: 12px / 16px. Larger heading roles retain the scale in `DESIGN.md`.
- Simplified email bodies inherit the application family across the iframe boundary. Original HTML email preserves sender typography.
- Code retains Geist Mono; marketing headlines retain Inter. The application no longer downloads or preloads Geist sans.

## Approved message comparison — 28 October 2026

Charlie selected **04 · Messages · baseline native 15** on Charlie 2 → avazal chat (`2EQO-0`): https://app.paper.design/file/01M5MVWX9965G95805FF0ZCJZP/p-J-0.

This confirms the shipped native font, 15px / 22px message body, 700-weight sender names, and unconstrained message width. Variants 05–07 (600-weight names, compact text or capped prose width) are explorations, not implementation requirements. Preserve the approved 14px / 20px composer and omit its @ toolbar button.

No renderer change was needed for this selection: these values already shipped in `f3b1a2b8`. Both installed application archives were verified against their packaged builds and both macOS signatures passed verification.

## Data

| Surface | Reads / writes |
|---|---|
| Typography | No API; shared CSS tokens and existing UI content. |
| Simplified email | Existing email content; the reader passes the computed application font into the isolated document. |

Validation: headless light/dark checks across chat, mail, calendar, preferences and sign-in; existing composer interactions; email document and corpus tests. Evidence in `design-plans/app-system-font/`.
