import type { agentConnection } from "@avazal/db/schema";
import { Provider } from "@avazal/schema/agents/connections/access";
import type { Connection } from "@avazal/schema/agents/connections/connection";
import { harnessOfProvider } from "@avazal/schema/agents/connections/providers";
import { Target } from "@avazal/schema/agents/runs/harness";
import type { AgentConnectionId } from "@avazal/schema/agents/runs/ids";
import { Option, Schema } from "effect";

export type ConnectionRow = Omit<typeof agentConnection.$inferSelect, "secret">;

const decodeTargets = Schema.decodeUnknownOption(Schema.Array(Target));
const decodeProvider = Schema.decodeUnknownSync(Provider);

const HINT_LENGTH = 4;

export const keyHint = (key: string) => `••••${key.slice(-HINT_LENGTH)}`;

export const viewOf = (row: ConnectionRow, userId: string): Connection => {
  const provider = decodeProvider(row.provider);
  return {
    id: row.id as AgentConnectionId,
    provider,
    harness: harnessOfProvider(provider),
    access:
      row.accessKind === "oauth"
        ? {
            _tag: "OAuth",
            scopes: row.scopes ?? [],
            expiresAt: row.expiresAt ?? row.updatedAt,
          }
        : { _tag: "Key", hint: row.hint },
    label: row.label,
    principal: row.principal,
    shared: row.shared,
    mine: row.ownerUserId === userId,
    status: row.status === "ok" ? "ok" : "broken",
    targets: Option.getOrElse(decodeTargets(row.targets), () => []),
    createdAt: row.createdAt,
  };
};
