# App cleanup review

This is a behavior-preserving cleanup of the existing Workspace and its clients. Ledger plan §14 and §16 phases 1.5–1.6 preserve the Workspace under `/w` and put the ledger dashboard at `/`. This PR changes neither route. The ledger app, API, and plan are untouched.

## Removed or consolidated

- **Web and shared UI — composer spacer.** The web spacer and shared frame spacer both render exactly `<span className="flex-1" />`. Chat channel/thread and task-comment composers keep their existing compound slot; mail compose and draft shell use the shared slot. No styles, state, or controls change.
- **Shared UI — SidePanel.** The private package's implementation, context, and dedicated test formed a closed import graph: tracked references outside it were design prose, not application imports. Current Workspace panels use other frames. The root design-doc correction is coordinated with cleanup D. The uncalled `List.Mark` component and the unused `VideoPlayer.Button` compound slot also go; the button implementation stays because play, volume, speed, fullscreen, and expand all import it directly. CodeMirror's unrelated `ListMark` tag stays.
- **Desktop — stale icon sources.** Nothing in tracked source, Electron packaging, release scripts, or icon generation refers to `icon-dev.png` or `icon-legacy.png`. Packaged icons and their generator stay; `sharp` is used by that generator.
- **Desktop and web E2E — helpers.** Native and Chat specs share one menu-item click helper in the Electron harness. The web artifact and desktop real-Slack fixtures share one PNG encoder. Both web PNGs and both desktop PNGs are byte-identical to the originals. The unchanged desktop PDF also matches. Kept all product specs and fixture scenarios.
- **CLI — input and response parsing.** Both callers had identical JSON-or-raw-text fallback logic; they now share that logic without changing flag or HTTP response handling. `UsageError` is only constructed inside the argument parser and need not be exported.
- **Docs site — internal generation.** Removed the `docsUrl` and `keyExample` generated bindings; repository search finds their names only at declaration and generated export. The key example is still used in generated command examples. The spec helper's component type is private and its unread `paths` type field is gone; generated OpenAPI is untouched. No docs page, URL, or navigation item was removed.

Twelve files were deleted, including seven component implementations (six unused and one duplicate). Two unused compound exports were also removed: the SidePanel namespace and `VideoPlayer.Button`. Outside this review, the diff removes 297 text lines and adds 88, for a net reduction of 209 lines. No route or dependency was removed.

## Kept or deferred

- **Web route tree.** No production route was proven unreachable. Landing/`/home`, auth and discovery, Markdown, share, and desktop handoff have router, test, or external entry points. Lack of a code link does not make a public route dead. The redirect migration landed separately in #1257.
- **Design previews and E2E.** The Paper parity manifest points at development routes and fixtures. `/dev/ambient` and `/dev/code-blocks` also have documented manual workflows. Keep these and tests that exercise current behavior.
- **Public assets.** No tracked references to `avazal-hero.png`, `mountains-dither.webp`, `mountains-dither-dark.webp`, `landing/inbox-dark.webp`, or `landing/inbox-light.webp`. The landing backdrop is rendered in code and social metadata refers to `og.png`. Keep the five candidates until inbound URLs or access data can rule out hotlinks; source search alone cannot.
- **Dependencies.** No removal established. Root Knip passes after route generation, but ignores docs and exempts script-loaded dependencies; the Electron packaging and icon scripts are independent evidence for retaining their dependencies.
- **Docs pages.** Keep Workspace onboarding, API, CLI and MCP content while those surfaces remain callable. Phase 10 calls for moving to ledger-first Mintlify only after an inbound link inventory, with redirects for moved Workspace guides.

## PROPOSED CUTS — Charlie's decision, not implemented

- **Gmail and AI drafts; Calendar and scheduling.** If the Workspace is deliberately narrowed later, review these as distinct product cuts. They are live routes and entitlement surfaces now; §14 and §16 phase 1.5 require preserving Workspace behavior. Keep the routes, guides, and tests unless a retirement and access plan is approved.
- **Legacy Workspace trigger UI and settings.** Retire only after each trigger kind moves under §16 phase 11. Do not delete still-configurable triggers, routes, docs, or tests early.
- **`/dev/keyboard`.** A directly reachable dev-only keyboard workbench with no tracked caller outside route registration. Confirm no manual workflow depends on it before deleting it.
