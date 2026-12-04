@AGENTS.md

Read the [Claude Code mapping](.agents/pstack/docs/harness/claude-code.md) once per session before using pstack. The bundle is vendored under `.agents/pstack` and linked into `.claude/skills`; update it with `bun run skills:pstack`, not by hand.

## Local follow-ups

Finish what the cloud session can verify. Put only steps that require an authorized local session under **Local follow-ups**, with exact commands and the result to check. The local session can pick these up without asking Charlie to relay them. For web setup, use the [Claude Code cloud runbook](docs/development/cloud-e2e.md#claude-code-on-the-web).

If results don't appear in the local session, open the existing cloud session's `claude.ai/code` link in a signed-in browser to read them or confirm that a follow-up arrived. In an authenticated CLI session, `claude -p "follow-up" --cloud <session-url>` sends one message without moving the session. To transfer work to the terminal instead, use **Open in → Terminal (copy command)** in the cloud session. [Teleport](https://code.claude.com/docs/en/claude-code-on-the-web) requires the same Claude account, a clean checkout of the same repository, and the cloud branch pushed to the remote. If Claude Code won't start a new local session because the folder isn't trusted, use a current trusted session where possible; don't bypass the trust prompt.
