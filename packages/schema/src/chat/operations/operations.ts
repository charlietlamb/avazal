import { Schema } from "effect";

export const ChatOperation = Schema.Literal(
  "profilePhoto",
  "usergroups",
  "invite",
  "connect",
  "featuredWorkflows",
  "schedule",
  "preferences",
  "threads",
  "savedItems",
  "drafts",
  "appAction",
  "makePrivate",
  "channelApps",
  "channelAutomations",
  "postingPermissions",
  "deleteChannel"
);
export type ChatOperation = typeof ChatOperation.Type;

export const ChatRole = Schema.Literal("admin", "member", "guest");
export type ChatRole = typeof ChatRole.Type;

export const OperationAvailability = Schema.Union(
  Schema.TaggedStruct("Available", {
    transport: Schema.Literal("oauth", "browser", "local"),
  }),
  Schema.TaggedStruct("MissingScope", { scopes: Schema.Array(Schema.String) }),
  Schema.TaggedStruct("SessionRequired", {}),
  Schema.TaggedStruct("Forbidden", { reason: Schema.String }),
  Schema.TaggedStruct("Unsupported", {}),
  Schema.TaggedStruct("Unavailable", { reason: Schema.String })
);
export type OperationAvailability = typeof OperationAvailability.Type;

export const ChatOperations = Schema.Record({
  key: ChatOperation,
  value: OperationAvailability,
});
export type ChatOperations = typeof ChatOperations.Type;
