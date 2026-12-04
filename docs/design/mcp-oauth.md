# MCP sign-in with OAuth

> Workspace doc. Its hosts don't change: the issuer stays `https://www.avazal.com/api/auth` and the resource `https://api.avazal.com/mcp`. The ledger's second issuer, at `/api/ledger/auth`, is in the [ledger plan](../ledger/plan.md) §12.

Status: built. Lets an MCP client add `https://api.avazal.com/mcp` by URL alone and sign in through the browser, following the [MCP authorization spec (2025-06-18)](https://modelcontextprotocol.io/specification/2025-06-18/basic/authorization). API keys keep working unchanged and stay the path for scripts and clients without OAuth.

## Pieces

| Role | What | Where |
| --- | --- | --- |
| Authorization server | Better Auth's OAuth 2.1 provider, [`@better-auth/oauth-provider`](https://www.better-auth.com/docs/plugins/oauth-provider) 1.6.33 (the successor to the deprecated `mcp` / `oidc-provider` plugins in 1.6) | `packages/auth/src/oauth/` |
| Issuer | `<web origin>/api/auth`, for example `https://www.avazal.com/api/auth`. The web app proxies `/api` to the API, so the session cookie the authorize step needs is already there | `BETTER_AUTH_URL` |
| Resource server | The MCP endpoint and the RPC API, which verify the token on every call | `apps/server/src/public/` |
| Login and consent | One web page, `/oauth`, using the existing Slack and Google sign-in | `apps/web/src/routes/oauth.tsx` |

## Flow

1. The client POSTs `initialize` to `/mcp` with no token. The API answers 401 with `WWW-Authenticate: Bearer realm="avazal", resource_metadata="<origin>/.well-known/oauth-protected-resource"`.
2. Protected resource metadata (RFC 9728) is served at `/.well-known/oauth-protected-resource` and `/.well-known/oauth-protected-resource/mcp`. It names the resource (`<origin>/mcp`), the issuer, `scopes_supported` and `bearer_methods_supported: ["header"]`.
3. Authorization server metadata (RFC 8414) is served by the plugin at `/.well-known/oauth-authorization-server/api/auth`, and at `/.well-known/oauth-authorization-server` for clients that only try the root. Both the API and the web origin answer them. No `openid-configuration`: we do not offer OpenID Connect.
4. The client registers itself (RFC 7591, `POST /api/auth/oauth2/register`, unauthenticated). Unauthenticated registrations are always public clients (`token_endpoint_auth_method: none`).
5. The browser opens `/api/auth/oauth2/authorize` with PKCE (S256 only, required for every client) and `state`. Redirect URIs must match a registered one exactly; loopback redirects may change port (RFC 8252).
6. No session: the plugin sends the browser to `/oauth` with a signed copy of the request. The person signs in with Slack or Google, and the plugin resumes the request.
7. No consent yet for this client, person and organization: `/oauth` shows the consent screen (client name, the organization, the access). Approving calls `oauth2/consent`, which redirects to the client with a code.
8. The client exchanges the code at `/api/auth/oauth2/token` with its `code_verifier` and `resource=<origin>/mcp` (RFC 8707). The plugin rejects any resource outside the allowed list.
9. The client calls `/mcp` with `Authorization: Bearer avz_at_…`.

## Tokens

| | Lifetime | Notes |
| --- | --- | --- |
| Authorization code | 10 minutes | One use |
| Access token | 1 hour | Opaque, prefix `avz_at_`. Stored as a SHA-256 hash. Checked against the database on every call, so revoking it takes effect immediately |
| Refresh token | 30 days | Prefix `avz_rt_`, hashed. Issued when the client registered the `refresh_token` grant and asked for `offline_access`. Rotates on every use; reusing an old one revokes the whole family (RFC 9700) |

Access tokens are opaque rather than JWTs so that disconnecting an app works at once. Every API call already reads the database to check an API key, so a token lookup costs the same.

Audience: token requests must name `https://api.avazal.com/mcp`. Local HTTP stacks may also use their web origin's `/mcp` proxy. The Avazal MCP server and its backing RPC API are the only services that accept these opaque tokens.

## Scopes

OAuth scopes are the API key scopes (`messages:read`, `tasks:write`, …, see `agent-scopes.ts`) plus `offline_access`. There is no separate permission model.

- A client that asks for nothing gets asked for everything; the person decides on the consent screen.
- The consent screen starts at **read access to everything the client asked for**, the same default as a new API key, and the person can raise or lower each area, never past what the client asked for. Sending messages, writing settings and every other write stay off unless the person turns them on.
- The token carries exactly the approved scopes. Consent is stored per client, person and organization; a later request for more scopes shows the screen again.

## How a token maps to a member

The authorization stores the organization the person approved for as the consent's reference id, and every token carries it. On each call the API:

1. Finds the token by hash, checks it has not expired and its client is enabled.
2. Looks up the member for (user, organization). A person who left the organization gets 401, as with a key.
3. Builds the same `Agent` a key produces: `credential: "oauth"`, the client's name, the approved scopes, and the consent id as the agent id.

From there the request goes through the same `AgentAuthentication` checks as an API key: billing access, scope per operation, ask-first operations and run claims. MCP `tools/list` is filtered by the same scopes.

## Organization

The token is bound to the organization the person is working in. Someone in several organizations picks one on the consent screen; picking another makes it their active organization, which is how Better Auth ties consent to an organization. Someone without an organization cannot approve.

## Revoking

- Settings → API keys lists **Connected apps** next to keys. Disconnect deletes the consent and every access and refresh token for that client, person and organization.
- Clients can revoke their own tokens with `POST /api/auth/oauth2/revoke` (RFC 7009).
- Leaving the organization stops every token at once.

## Closed endpoints

Better Auth's client and consent management endpoints (`create-client`, `update-client`, `delete-client`, `get-clients`, `client/rotate-secret`, `get-consent(s)`, `update-consent`, `delete-consent`) are disabled. Connected apps are managed through `/v1/agents/apps`, which is scoped to the member's organization.

## Verification

Run the browser flow against the hermetic Slack fake. The MCP SDK starts with only the server URL, then discovers the metadata, registers, signs in through the browser, calls tools and verifies that disconnecting stops the token.

```bash
source scripts/e2e/services.sh
E2E_SLACK_PORT="$(free_port)" E2E_SLACK_CONTROL_PORT="$(free_port)" \
  bun run test:e2e apps/web/e2e/specs/96-mcp-oauth.spec.ts
```

## Gaps

- [Client ID Metadata Documents](https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization) (the newer alternative to registration) arrive with Better Auth 1.7's `mcp()` plugin, which wraps this same provider. Upgrading is a separate change.
- The `/oauth` page has no Paper board yet.
