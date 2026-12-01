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
).annotations({
  identifier: "OperationAvailability",
  description: "Whether a chat operation can run, and why not when it can't.",
});
export type OperationAvailability = typeof OperationAvailability.Type;

const unsupported = (): OperationAvailability => ({ _tag: "Unsupported" });

/* Operations an older API doesn't list yet decode as Unsupported, so a newer web build keeps working. */
export const ChatOperations = Schema.Struct(
  Object.fromEntries(
    ChatOperation.literals.map((operation) => [
      operation,
      Schema.optionalWith(OperationAvailability, { default: unsupported }),
    ])
  ) as {
    readonly [K in ChatOperation]: Schema.optionalWith<
      typeof OperationAvailability,
      { default: typeof unsupported }
    >;
  }
);
export type ChatOperations = typeof ChatOperations.Type;
