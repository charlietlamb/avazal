---
title: Avazal authentication for agents
description: Connect an MCP client with OAuth or authenticate an integration with a scoped API key.
canonical: https://www.avazal.com/auth.md
---

# Authenticate to Avazal

## Pick a server and credential

Use the [MCP connection guide](https://docs.avazal.com/connect-mcp) to choose a server. Workspace (`/workspace/mcp`) and Ledger (`/mcp`) use separate credentials and scopes. The [public documentation MCP server](https://docs.avazal.com/mcp) needs no credentials and cannot access private data.

Use OAuth when a person is present to approve the client. For unattended connections, have the member create a key in **Settings → API keys** in the relevant app and grant only the scopes needed. Store the key in a secret manager. Workspace keys start with `avz_`; Ledger keys start with `avl_`.

## Discover OAuth for the selected instance

Add the hosted Workspace URL `https://api.avazal.com/workspace/mcp`, or use `/workspace/mcp` on your own deployment's public MCP/API origin. Start from that URL, not from a hardcoded sign-in origin. Follow the `WWW-Authenticate` challenge to protected resource metadata and use its `authorization_servers` to find the issuer's authorization server metadata.

For a new client, register using the advertised `registration_endpoint`. Start authorization code with S256 PKCE at the `authorization_endpoint`. A member signs in and approves the relevant workspace or organization and the required scopes. Exchange the code at the `token_endpoint` using the verifier and the resource URL from discovery. With Workspace's `?tools=operations` option, still use the resource URL as advertised, without adding the toolset query.

## Use and revoke credentials

Send the OAuth access token or API key as `Authorization: Bearer <credential>`. Read the [Workspace API reference](https://api.avazal.com/workspace/v1/docs) or [Ledger API reference](https://docs.avazal.com/api-reference/overview) for operation scopes.

On a `401`, check the credential or reconnect. On a `403`, check the instance, workspace or organization, and granted scopes. Revoke keys or disconnect OAuth clients in the app's API key settings.
