---
title: Avazal authentication for agents
description: Connect an MCP client with OAuth or authenticate an integration with an API key.
canonical: https://www.avazal.com/auth.md
---

# Authenticate to Avazal

## Discover and pick a method

Use [OAuth](https://docs.avazal.com/connect) for a user-present MCP connection or an [API key](https://docs.avazal.com/authentication) for an unattended integration. The [public documentation MCP server](https://docs.avazal.com/mcp) does not need credentials and cannot access workspace data.

## Register, approve and exchange

Add `https://api.avazal.com/mcp` to an OAuth-capable MCP client. Follow the `WWW-Authenticate` resource metadata URL in an unauthorized response and use its advertised authorization server. The client handles registration and the OAuth authorization-code exchange with PKCE. A workspace member signs in and approves the workspace and scopes. Avazal does not offer anonymous workspace access or a separate agent identity exchange.

For an API key, have a workspace member create one under **Settings → API keys** with only the scopes needed for your operations. Store credentials outside source control.

## Use the credential

For MCP, send the OAuth access token or API key as `Authorization: Bearer <credential>`. For HTTP API calls, send the API key as a bearer credential or in the `x-api-key` header. See the [API reference](https://docs.avazal.com/api-reference/overview) for each operation's required scopes.

## Errors and revocation

For a 401, check the credential or reconnect. For a 403, verify the workspace and approved scopes rather than retrying blindly. Revoke keys under **Settings → API keys**, or disconnect the OAuth client under **Connected apps**.
