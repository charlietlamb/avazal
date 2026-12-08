import { Context, Schema } from "effect";
import { OrganizationRole } from "./access/org-permissions";
import { AgentScopes } from "./agents/agent-scopes";
import { ActingIdentity } from "./agents/identity";
import { OperationName } from "./agents/runs/events";
import { AgentRunId } from "./agents/runs/ids";
import { ConversationId } from "./chat/ids";
import { ItemMove } from "./tasks/item-move";

const AuthId = <B extends string>(brand: B) =>
  Schema.NonEmptyTrimmedString.pipe(Schema.brand(brand));

export const UserId = AuthId("UserId");
export type UserId = typeof UserId.Type;

export const OrganizationId = AuthId("OrganizationId");
export type OrganizationId = typeof OrganizationId.Type;

export const MemberId = AuthId("MemberId");
export type MemberId = typeof MemberId.Type;

export const Session = Schema.Struct({
  organizationId: Schema.String,
  userId: Schema.String,
});
export type Session = typeof Session.Type;

export const AgentId = AuthId("AgentId");
export type AgentId = typeof AgentId.Type;

export const AgentCredential = Schema.Literal("api_key", "oauth");
export type AgentCredential = typeof AgentCredential.Type;

export const RunPlace = Schema.Struct({
  conversationId: Schema.optional(ConversationId),
  threadId: Schema.optional(Schema.String),
  threadRootId: Schema.optional(Schema.String),
  task: Schema.optional(Schema.NonEmptyTrimmedString),
  inputs: Schema.optional(Schema.Array(Schema.String)),
  move: Schema.optional(ItemMove),
  ask: Schema.optional(Schema.Literal(true)),
});
export type RunPlace = typeof RunPlace.Type;

export const PreapprovedTool = Schema.Literal(
  "messages_create",
  "tasks_update",
  "comments_create"
);
export type PreapprovedTool = typeof PreapprovedTool.Type;

export const RunApprovals = Schema.Struct({
  preapproved: Schema.Array(PreapprovedTool),
  places: Schema.Array(RunPlace),
  reads: Schema.NullOr(Schema.Array(ConversationId)),
});
export type RunApprovals = typeof RunApprovals.Type;

export const RunGrant = Schema.Struct({
  runId: AgentRunId,
  organizationId: OrganizationId,
  place: RunPlace,
  tools: Schema.Array(OperationName),
  preapproved: Schema.optional(RunApprovals.fields.preapproved),
  places: Schema.optional(RunApprovals.fields.places),
  reads: Schema.optional(RunApprovals.fields.reads),
});
export type RunGrant = typeof RunGrant.Type;

export const Agent = Schema.Struct({
  agentId: AgentId,
  credential: AgentCredential,
  name: Schema.String,
  scopes: AgentScopes,
  identityId: Schema.optional(
    Schema.NonEmptyTrimmedString.pipe(Schema.brand("AgentIdentityId"))
  ),
  identity: Schema.optional(ActingIdentity),
  run: Schema.optional(RunGrant),
  client: Schema.optional(Schema.Literal("mcp")),
});
export type Agent = typeof Agent.Type;

export const Member = Schema.TaggedStruct("Member", {
  userId: UserId,
  organizationId: OrganizationId,
  memberId: MemberId,
  role: OrganizationRole,
  agent: Schema.optional(Agent),
  sessionId: Schema.optional(Schema.NonEmptyTrimmedString),
});
export type Member = typeof Member.Type;

export const Guest = Schema.TaggedStruct("Guest", { userId: UserId });
export type Guest = typeof Guest.Type;

export const Principal = Schema.Union(Member, Guest);
export type Principal = typeof Principal.Type;

export class CurrentMember extends Context.Tag("@avazal/schema/CurrentMember")<
  CurrentMember,
  Member
>() {}
