# Native application typography

Source: Paper Charlie 2 → Avazal run → `00 · Approved native typography · app-wide` (`2EPT-0`). This revision supersedes sans font-family values on previous application boards; their role sizes, weights, line heights, spacing and colours remain unchanged.

- `--font-system` is the native platform stack: `-apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif`. Both `--font-sans` and `--font-heading` resolve to it. macOS renders San Francisco.
- Shell, chat, mail, calendar, preferences, dialogs and authentication inherit the same family. Composers need no local override.
- Editor and placeholder: 14px / 20px regular. Message text: 15px / 22px. Navigation: 13px / 20px. Pills and captions: 12px / 16px. Larger heading roles retain the scale in `DESIGN.md`.
- Simplified email bodies inherit the application family across the iframe boundary. Original HTML email preserves sender typography.
- Code retains Geist Mono; marketing headlines retain Inter. The application no longer downloads or preloads Geist sans.

## Data

| Surface | Reads / writes |
|---|---|
| Typography | No API; shared CSS tokens and existing UI content. |
| Simplified email | Existing email content; the reader passes the computed application font into the isolated document. |

Validation: headless light/dark checks across chat, mail, calendar, preferences and sign-in; existing composer interactions; email document and corpus tests. Evidence in `design-plans/app-system-font/`.
