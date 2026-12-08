import { orgScope } from "@avazal/crypto/scopes/scope";
import { sealedTable } from "@avazal/crypto/sealing/sealed-table";
import { agentIdentity } from "@avazal/db/schema";
import { AgentScope } from "@avazal/schema/agents/agent-scopes";
import {
  AgentIdentity,
  type AgentIdentityId,
  DEFAULT_MODEL,
  Fronts,
  IdentityAudience,
  IdentityReach,
  IdentityScope,
  Posting,
} from "@avazal/schema/agents/identity";
import { Option, Schema } from "effect";

export const SealedIdentities = sealedTable(agentIdentity, {
  scope: ["organizationId", orgScope],
  rowId: ["id"],
  cells: { instructions: Schema.NullOr(Schema.String) },
});

type Row = Omit<typeof agentIdentity.$inferSelect, "instructions" | "photo"> & {
  readonly instructions: string | null;
  readonly transferredFromName: string | null;
  readonly uploaded: boolean;
};

const StoredTransfer = Schema.Struct({
  fromUserId: Schema.String,
  byNewOwner: Schema.Boolean,
  at: Schema.Date,
});

const isScope = Schema.is(AgentScope);
const decodeReach = Schema.decodeUnknownOption(IdentityReach);
const decodeAudience = Schema.decodeUnknownOption(IdentityAudience);
const decodeScope = Schema.decodeUnknownOption(IdentityScope);
const decodeFronts = Schema.decodeUnknownOption(Fronts);
const decodePosting = Schema.decodeUnknownOption(Posting);
const decodeTransfer = Schema.decodeUnknownOption(StoredTransfer);
export const encodeTransfer = Schema.encodeSync(StoredTransfer);

export const toIdentity = (row: Row): AgentIdentity => ({
  id: row.id as AgentIdentityId,
  ownerUserId: AgentIdentity.fields.ownerUserId.make(row.ownerUserId),
  name: row.name,
  handle: row.handle,
  picture: row.picture,
  uploaded: row.uploaded,
  instructions: row.instructions ?? "",
  permissions: row.permissions.filter(isScope) as AgentIdentity["permissions"],
  reach: Option.getOrElse(
    decodeReach(row.reach),
    (): IdentityReach => ({ _tag: "Owner" })
  ),
  audience: Option.getOrElse(decodeAudience(row.audience), () => "owner"),
  scope: Option.getOrElse(decodeScope(row.scope), () => DEFAULT_MODEL.scope),
  fronts: Option.getOrElse(
    decodeFronts(row.fronts),
    () => DEFAULT_MODEL.fronts
  ),
  posting: Option.getOrElse(
    decodePosting(row.posting),
    () => DEFAULT_MODEL.posting
  ),
  postAsOwnerFallback: row.postAsOwnerFallback,
  transfer: Option.getOrNull(
    Option.map(decodeTransfer(row.transfer), ({ byNewOwner, at }) => ({
      fromName: row.transferredFromName ?? "A teammate",
      byNewOwner,
      at,
    }))
  ),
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

const CONNECTION_CONSTRAINT = "agent_identities_connection_key";

export const frontsTaken = (error: unknown) =>
  mentions(error, CONNECTION_CONSTRAINT);

export const takenField = (error: unknown) =>
  mentions(error, NAME_CONSTRAINT) ? ("name" as const) : ("handle" as const);
