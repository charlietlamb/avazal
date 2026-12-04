@AGENTS.md

Read the [Claude Code mapping](.agents/pstack/docs/harness/claude-code.md) once per session before using pstack. The bundle is vendored under `.agents/pstack` and linked into `.claude/skills`; update it with `bun run skills:pstack`, not by hand.

Finish what the cloud session can verify. Put only steps that require an authorized local session under **Local follow-ups**, with exact commands and the result to check. The local session can pick these up without asking Charlie to relay them. If an existing cloud session doesn't report back to the Mac, open its claude.ai link in Claude in Chrome to check its results or confirm that a follow-up arrived. If Claude Code won't start another local session because the folder isn't trusted, use the current session where possible rather than bypassing the trust prompt.
