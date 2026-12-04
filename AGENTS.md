# Agent notes

- For UI decisions, use [the design system](DESIGN.md). Paper wins over repo specs; update the board first, then the affected spec and code. Move replaced boards to the superseded page and mark unsupported designs as parked.
- Use [Charlie](.agents/skills/charlie/SKILL.md) for frontend, [Effect](.agents/skills/effect/SKILL.md) for backend, [motion](.agents/skills/motion/SKILL.md) for animation, and [code standards](.agents/skills/code-standards/SKILL.md) for TypeScript structure. Follow nearby code before introducing a pattern. Use [no-layout-shift](.agents/skills/no-layout-shift/SKILL.md) for loading states, [layout-shifts](.agents/skills/layout-shifts/SKILL.md) for a full sweep, and [talk-to-customers](.agents/skills/talk-to-customers/SKILL.md) for discovery.
- Run lint, typecheck, unused-code checks, and tests locally or in an agent workspace; see the [pre-commit hook](.husky/pre-commit) for the sequence. GitHub Actions is for server deploys and desktop releases only; do not add check workflows or gate deploys on them.
- Do not launch visible Electron QA or restart the installed app on Charlie's working desktop. Use headless checks or an isolated desktop session.
- For end-to-end work, start with the [cloud E2E skill](.agents/skills/cloud-e2e/SKILL.md). Use the hermetic tiers unless the task needs live providers.
- Keep changes focused and let code explain itself. If a comment is necessary, use a short block comment for why, not what, apart from tool-required directives. Do not add AI attribution to commits, PR descriptions, or repository content.
