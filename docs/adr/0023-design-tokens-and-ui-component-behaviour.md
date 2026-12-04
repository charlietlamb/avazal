# 0023. Design tokens and UI component behaviour

Status: Accepted

## Context

Shared UI tokens and components are consumed from several packages and run under Base UI, which touches the DOM when its modules load. Colour tokens and sticky surfaces each have rendering edge cases.

## Decisions

### Server-side picture tones mirror the CSS tokens

`PICTURE_TONES` holds the light-theme `--avatar-*` tokens from `packages/ui/src/styles/theme.css`; `picture-tones.test.ts` keeps them equal. Changing one side alone breaks the test. Applies to `packages/auth/src/agents/pictures/picture-tones.ts` (`PICTURE_TONES`).

### One-colour brand logos are inverted by the client

A one-colour black or white glyph vanishes on a matching theme, so `monochrome` flags it and the client inverts it there. Logos without known colours often adapt themselves. Applies to `packages/auth/src/organizations/brand-profile.ts` (`monochrome`).

### Table outlines sit over the content

The outline sits over the content so the opaque sticky header cannot hide its top edge. Applies to `packages/ui/src/components/tables/data-table.tsx` (`FRAMES`).

### Base UI loads after the test DOM is installed

Base UI reads the DOM when its modules first load, so static-markup tests must not load them before the DOM tests install one. Applies to `packages/ui/src/lib/test-dom-preload.ts` (`installDom` call).
