---
name: connect-avazal
description: Connect an MCP client or HTTP integration to an Avazal workspace with the right credentials and scopes.
---

# Connect Avazal

Use this skill to connect an agent to Avazal for searching workspace context and working with messages, tasks, documents, or calendar events.

1. For public product or integration questions, start with the [developer documentation](https://docs.avazal.com/llms.txt). No workspace credentials are needed.
2. To access workspace data with MCP, add `https://api.avazal.com/workspace/mcp` to a client that supports Streamable HTTP and OAuth. Ask a workspace member to sign in and approve the minimum required scopes. Follow the [MCP connection guide](https://docs.avazal.com/connect) for client-specific configuration.
3. For unattended HTTP integrations, have a workspace member create a scoped API key under **Settings → API keys**. Store it in a secret manager and follow the [quickstart](https://docs.avazal.com/quickstart) to confirm the identity and scopes with `me.get`.
4. Read the [tool catalogue](https://docs.avazal.com/mcp-tools) or [API reference](https://docs.avazal.com/api-reference/overview) before acting. Start with reads and confirm externally visible changes, such as sending a message, with the user.
5. On a 401, check credentials or reconnect. On a 403, check the workspace and granted scopes. See the [authentication guide](https://www.avazal.com/auth.md) for revocation instructions.
