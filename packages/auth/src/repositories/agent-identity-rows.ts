import { orgScope } from "@avazal/crypto/scopes/scope";
import { sealedTable } from "@avazal/crypto/sealing/sealed-table";
import { agentIdentity } from "@avazal/db/schema";
import { AgentScope } from "@avazal/schema/agents/agent-scopes";
import {
  type AgentIdentity,
  type AgentIdentityId,
  IdentityAudience,
  IdentityReach,
} from "@avazal/schema/agents/identity";
import { Option, Schema } from "effect";

export const SealedIdentities = sealedTable(agentIdentity, {
  scope: ["organizationId", orgScope],
  rowId: ["id"],
  cells: { instructions: Schema.NullOr(Schema.String) },
});

type Row = Omit<typeof agentIdentity.$inferSelect, "instructions"> & {
  readonly instructions: string | null;
};

const isScope = Schema.is(AgentScope);
const decodeReach = Schema.decodeUnknownOption(IdentityReach);
const decodeAudience = Schema.decodeUnknownOption(IdentityAudience);

export const toIdentity = (row: Row): AgentIdentity => ({
  id: row.id as AgentIdentityId,
  ownerUserId: row.ownerUserId,
  name: row.name,
  handle: row.handle,
  avatarUrl: row.avatarUrl,
  picture: row.picture,
  instructions: row.instructions ?? "",
  permissions: row.permissions.filter(isScope) as AgentIdentity["permissions"],
  reach: Option.getOrElse(
    decodeReach(row.reach),
    (): IdentityReach => ({ _tag: "Owner" })
  ),
  audience: Option.getOrElse(decodeAudience(row.audience), () => "owner"),
  enabled: row.enabled,
  createdAt: row.createdAt,
  updatedAt: row.updatedAt,
});

const NAME_CONSTRAINT = "agent_identities_name_key";

const mentions = (error: unknown, text: string): boolean =>
  typeof error === "object" &&
  error !== null &&
  (("constraint" in error && error.constraint === text) ||
    ("cause" in error && mentions(error.cause, text)));

export const takenField = (error: unknown) =>
  mentions(error, NAME_CONSTRAINT) ? ("name" as const) : ("handle" as const);
