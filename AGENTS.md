# Agent notes

- For UI decisions, use [the design system](DESIGN.md). Paper wins over repo specs; update the board first, then the affected spec and code. Move replaced boards to the superseded page and mark unsupported designs as parked.
- Do not launch visible Electron QA or restart the installed app on Charlie's working desktop. Use headless checks or an isolated desktop session.
- For end-to-end work, start with the [cloud E2E skill](.agents/skills/cloud-e2e/SKILL.md). Use the hermetic tiers unless the task needs live providers.
- Keep changes focused. Do not add AI attribution to commits, PR descriptions, or repository content.
