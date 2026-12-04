# Composer refinement · 28 October 2026

Historical validation of the October boards, not current geometry or a fresh test result. The 24px attachment pills and 10px card were superseded by the [outlined card and attachment tiles](composer-spec.md). The native 14 / 20 typography decision still applies. Paths under `design-plans/` and test results refer to local artifacts, not checked-in evidence.

Approved source: Charlie 2 → avazal chat → `01 · Exact Avazal run · icon cleanup`, board `2DXL-0`, attachment composer `2E3B-0`.

- Text → file pills → toolbar in channel and thread composers.
- Compared Paper computed styles with the real 620px composer: 10px radius, 15/22 editor, 24px file pills, 6px pill radius, 24px buttons, 16px toolbar glyphs, 24×24 viewBox and 1.75 stroke. Dark raised surface is #18181B; light is #FFFFFF.
- Three headless Chrome checks passed: dark/light geometry and file removal/send; pending and failed uploads block Send until removed. Screenshots reviewed in both themes. This is visual and geometry verification, not a claim of identical rasterization between Paper and Chromium.
- Lint, typecheck, knip and unit tests passed. React Doctor reported five maintainability warnings for the icon factory exports/registry; no runtime correctness errors.
- Rebuilt and installed Avazal and Avazal Dev. Verified signatures, source/installed file hashes and unchanged login-session hashes. Reloaded both at the user's request; authenticated native renderers displayed all four approved toolbar icons. Restored their prior routes after inspection.

Evidence: `design-plans/composer-refinement/` and the Playwright outputs in `apps/web/test-results/design/playwright/`. Regression checks: `apps/web/e2e/design-specs/composer-refinement.spec.ts`.

## Native typography follow-up

Approved source: Charlie 2 → avazal chat → `03 · Approved · Native system composer · 14 / 20`, board `2EME-0`.

- Composer frame uses the native system font, including file pills and toolbar labels. Editor and placeholder use 14px regular text with a 20px line height, matching the installed Codex desktop defaults; Cursor’s conversation scale also defaults to 14px. Forward notes use the same input typography. Sent messages keep their existing scale.
- Chrome DevTools `CSS.getPlatformFontsForNode` confirmed `.SF NS` / `.SFNS-Regular`, non-custom, for the actual “Hello world” editor text on macOS.
- Four headless Chrome checks pass: exact light/dark editor and placeholder typography and file geometry, remove/send, upload gating, and typed @ suggestions with no mention toolbar button. The focused fixture contains an existing draft, so the mention check clears it before typing a trigger. Cold Vite startup is allowed 30 seconds to hydrate before interaction checks.
- Lint, typecheck, knip and unit tests passed. Evidence: `design-plans/composer-system-font/`.
