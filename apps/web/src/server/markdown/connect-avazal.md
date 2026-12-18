---
name: connect-avazal
description: Connect an MCP client or HTTP integration to an Avazal workspace with the right credentials and scopes.
---

# Connect Avazal

1. For public questions, start with the [developer documentation](https://docs.avazal.com/llms.txt) or its credential-free MCP server at `https://docs.avazal.com/mcp`.
2. For workspace data, connect over Streamable HTTP to `https://api.avazal.com/workspace/mcp` for hosted Avazal, or to `/workspace/mcp` on the self-hosted instance's public MCP/API origin. Follow OAuth discovery from that instance and have the member approve only the scopes needed. For unattended use, have the member create a scoped key in that Workspace's **Settings → API keys** and send it as a bearer credential. Check identity with `whoami` (workflow MCP) or `me.get` (HTTP).
3. Read the [toolset guide](https://docs.avazal.com/connect-mcp#workspace-toolsets) and call `tools/list` to discover tools allowed by the credential. Use the default workflow tools to search or read messages, tasks, documents, files, and calendar data from connected sources. Add `?tools=operations` only if you want one tool per API operation. Confirm externally visible actions with the user before calling them.
4. For organization activity and evidence, use [Ledger](https://docs.avazal.com/connect-mcp#connect-to-ledger) with its separate endpoint and credentials, not the Workspace key.
5. On a `401`, check credentials or reconnect. On a `403`, check the selected instance and granted scopes. See the [authentication guide](https://www.avazal.com/auth.md) for revocation.
