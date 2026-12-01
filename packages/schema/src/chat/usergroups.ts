import { Schema } from "effect";
import { ExternalId, SlackMemberId } from "./ids";

const Name = Schema.Trimmed.pipe(Schema.minLength(1), Schema.maxLength(80));
const Handle = Schema.String.pipe(Schema.pattern(/^[a-z0-9][a-z0-9_-]{0,79}$/));
const Description = Schema.String.pipe(Schema.maxLength(500));

export const UsergroupCommand = Schema.Union(
  Schema.TaggedStruct("Create", {
    name: Name,
    handle: Handle,
    description: Description,
  }),
  Schema.TaggedStruct("Update", {
    id: ExternalId,
    name: Name,
    handle: Handle,
    description: Description,
  }),
  Schema.TaggedStruct("SetMembers", {
    id: ExternalId,
    expectedMemberIds: Schema.Array(SlackMemberId).pipe(Schema.maxItems(1000)),
    memberIds: Schema.NonEmptyArray(SlackMemberId).pipe(Schema.maxItems(1000)),
  }),
  Schema.TaggedStruct("Enable", { id: ExternalId }),
  Schema.TaggedStruct("Disable", { id: ExternalId })
);
export type UsergroupCommand = typeof UsergroupCommand.Type;

export const UsergroupWriteResult = Schema.Struct({ id: ExternalId });
export type UsergroupWriteResult = typeof UsergroupWriteResult.Type;
