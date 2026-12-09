@AGENTS.md

# Working in this repo

## Skills

Read the matching skill in `.agents/skills` or `.claude/skills` before writing code:

- `effect` and `effect-composition` for anything Effect: services, layers, schemas, config, HTTP, tests.
- `code-standards` for file structure, size and naming in every TypeScript file.
- `charlie` for React and TypeScript in `apps/web` and `packages/ui`. It is the "opinionated" standard; follow it with `composition-patterns`, `tanstack-query-best-practices` and `design-system`.
- `no-layout-shift` for loading and skeleton states; `layout-shifts` (`/layout-shifts`) to sweep the whole app for shifts and fix them with before and after videos.
- `motion` for any animation or transition. It sets the order of Emil Kowalski's skills (`prototype`, `animate`, `break-ui`, `review-animations`, `learn-taste`), which are vendored in `.agents/skills` from `emilkowalski/skills`.
- `feature-creep` (`/feature-creep`) on every feature or UI task: build exactly what was asked or designed, no extra UI, settings or changes.
- `talk-to-customers` for customer discovery, interviews, research synthesis, and deciding whether a feature solves a real customer problem.
- pstack (`poteto-mode`, `in-your-own-words`, `how`, `why`, `interrogate`, `swarm`, `tdd`, `unslop`, the `principle-*` skills and the rest) is vendored in `.agents/pstack` and linked into `.claude/skills`. Read `.agents/pstack/docs/harness/claude-code.md` once per session to map its Cursor names; `<pstack>` is `.agents/pstack`, and `pstack:poteto-agent` is the `poteto-agent` project agent. Update it with `bun run skills:pstack`, never by hand.

Before adding a pattern, find the existing one in `apps/server`, `apps/web` or `packages/*` and copy its shape. Don't invent new layers, helpers or folders when one already fits.

## Rules

- No comments. Code explains itself through names and structure. Decisions go in `docs/adr`; hacks get a GitHub issue and a real fix. `bun run check:comments` enforces this with a ratchet, and `/delete-comment` clears what is left.
- No AI attribution anywhere: no `Co-Authored-By` trailers, no "Generated with" footers.
- Design tokens only (`DESIGN.md`). One brand button per view. No coloured text, accent bars or tinted banners.
- Keep diffs small and focused on the task. Don't refactor unrelated code.

## Before you're done

Run and pass, in order:

```
bun run fix
bun run check
bun run typecheck
bun run knip
bun run test
```

Run integration tests with `bun run test:integration`. The harness can start private PostgreSQL and moto without Docker.
