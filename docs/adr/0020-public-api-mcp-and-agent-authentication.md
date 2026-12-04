# 0020. Public API, MCP and agent authentication

Status: Accepted

## Context

Agents reach the public API with scoped keys and use it through a stateless MCP server. MCP clients and browsers each have protocol assumptions that must be matched, and a key must never grant more than its scopes.

## Decisions

### Only differing tool hints are sent

MCP clients assume the default for an absent hint, so only the hints that differ are sent, and `destructiveHint` always is. Applies to `apps/server/src/public/mcp/mcp-server.ts` (`changedHints`).

### One MCP server per request

One server per request: the key's scopes decide which tools, resources and prompts exist, and nothing outlives the call. Applies to `apps/server/src/public/mcp/mcp-server.ts` (`makeMcpServer`).

### Foreign origins are refused

Browsers always send Origin; a foreign one means a page is trying to reach the server through the user's network, so it is refused. Applies to `apps/server/src/public/mcp/mcp-handler.ts` (`isForeignOrigin`).

### MCP is stateless streamable HTTP

Every POST carries the key, so there is no session to resume and no server-initiated stream to open with GET. Applies to `apps/server/src/public/mcp/mcp-handler.ts` (`makeMcpHandler`).

### Targetless operations still need a usable scope

A target-scoped operation with no readable target still needs some scope it could use; the handler then rejects the input. Applies to `apps/server/src/public/agent-authentication.ts` (`scopeFor`).

### Agent keys are minted only by `AgentCredentials`

Keys are minted and revoked only through `AgentCredentials`, which pins the organization and scopes; the plugin's own HTTP routes (`AGENT_KEY_PATHS`) stay closed. Applies to `packages/auth/src/agents/agent-key-options.ts` (`AGENT_KEY_PATHS`).

### Only object responses get an MCP output schema

MCP structured results must be objects, so only object responses get an output schema. Applies to `packages/schema/src/public/catalog.ts` (`outputSchemaOf`).

### Deep unions are summarised for agents

Deep unions an agent rarely builds by hand are described in one line instead of in full; the API still validates the whole shape. Applies to `packages/schema/src/public/mcp-tools.ts` (`SUMMARISED_DEFINITIONS`).
