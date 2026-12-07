---
title: Avazal authentication for agents
description: Connect an MCP client with OAuth or authenticate an integration with an API key.
canonical: https://www.avazal.com/auth.md
---

# Authenticate to Avazal

## Discover and pick a method

Use [OAuth](https://docs.avazal.com/connect) for a user-present MCP connection or an [API key](https://docs.avazal.com/authentication) for an unattended integration. The [public documentation MCP server](https://docs.avazal.com/mcp) does not need credentials and cannot access workspace data.

## Register, approve and exchange

Add `https://api.avazal.com/workspace/mcp` to an OAuth-capable MCP client. Follow the `WWW-Authenticate` challenge to the [protected resource metadata](https://api.avazal.com/.well-known/oauth-protected-resource). It identifies the issuer, `https://www.avazal.com/api/auth`, whose [OAuth authorization server metadata](https://www.avazal.com/.well-known/oauth-authorization-server/api/auth) lists the registration, authorization and token endpoints.

The client registers using the metadata’s `registration_endpoint`, then starts an authorization-code flow with S256 PKCE at the `authorization_endpoint`. A workspace member signs in and approves the workspace and scopes. The client exchanges the returned code at the `token_endpoint` using the PKCE verifier and the MCP resource `https://api.avazal.com/workspace/mcp`. Avazal does not offer anonymous workspace access or a separate agent identity exchange.

For an API key, have a workspace member create one under **Settings → API keys** with only the scopes needed for your operations. Store credentials outside source control.

## Use the credential

For MCP, send the OAuth access token or API key as `Authorization: Bearer <credential>`. For HTTP API calls, send the API key as a bearer credential or in the `x-api-key` header. See the [API reference](https://docs.avazal.com/api-reference/overview) for each operation's required scopes.

## Errors and revocation

For a 401, check the credential or reconnect. For a 403, verify the workspace and approved scopes rather than retrying blindly. Revoke keys under **Settings → API keys**, or disconnect the OAuth client under **Connected apps**.
