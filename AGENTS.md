# Agent notes

- For UI decisions, use [the design system](DESIGN.md). Paper wins over repo specs; update the board first, then the affected spec and code. Move replaced boards to the superseded page and mark unsupported designs as parked.
- Use [Charlie](.agents/skills/charlie/SKILL.md) for frontend, [Effect](.agents/skills/effect/SKILL.md) for backend, and [motion](.agents/skills/motion/SKILL.md) for animations and transitions. Follow nearby code before introducing a pattern.
- Do not launch visible Electron QA or restart the installed app on Charlie's working desktop. Use headless checks or an isolated desktop session.
- For end-to-end work, start with the [cloud E2E skill](.agents/skills/cloud-e2e/SKILL.md). Use the hermetic tiers unless the task needs live providers.
- Keep changes focused and let code explain itself; comments are for a necessary reason, not a description of the code. Do not add AI attribution to commits, PR descriptions, or repository content.
