# Composer refinement · 28 October 2026

Approved source: Charlie 2 → avazal chat → `01 · Exact Avazal run · icon cleanup`, board `2DXL-0`, attachment composer `2E3B-0`.

- Text → file pills → toolbar in channel and thread composers.
- Compared Paper computed styles with the real 620px composer: 10px radius, 15/22 editor, 24px file pills, 6px pill radius, 24px buttons, 16px toolbar glyphs, 24×24 viewBox and 1.75 stroke. Dark raised surface is #18181B; light is #FFFFFF.
- Three headless Chrome checks passed: dark/light geometry and file removal/send; pending and failed uploads block Send until removed. Screenshots reviewed in both themes. This is visual and geometry verification, not a claim of identical rasterization between Paper and Chromium.
- Lint, typecheck, knip and unit tests passed. React Doctor reported five maintainability warnings for the icon factory exports/registry; no runtime correctness errors.
- Rebuilt and installed Avazal and Avazal Dev. Verified signatures, source/installed file hashes and unchanged login-session hashes. Reloaded both at the user's request; authenticated native renderers displayed all four approved toolbar icons. Restored their prior routes after inspection.

Evidence: `design-plans/composer-refinement/` and the Playwright outputs in `apps/web/test-results/design/playwright/`. Regression checks: `apps/web/e2e/design-specs/composer-refinement.spec.ts`.
