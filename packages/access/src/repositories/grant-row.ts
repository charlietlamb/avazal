import { GrantId } from "@avazal/schema/access/ids";
import { Level } from "@avazal/schema/access/level";
import { Grantee, ShareableRef } from "@avazal/schema/access/object-ref";
import { OrganizationId, UserId } from "@avazal/schema/principal";
import { Effect, Schema } from "effect";

const Column = Schema.NullOr(Schema.String);

const Columns = Schema.Struct({
  mailThreadId: Column,
  contactId: Column,
  calendarEventId: Column,
  granteeUserId: Column,
  granteeConversationId: Column,
});
type Columns = typeof Columns.Type;

const refOf = (columns: Columns) => {
  if (columns.mailThreadId !== null) {
    return { _tag: "MailThread", id: columns.mailThreadId };
  }
  if (columns.contactId !== null) {
    return { _tag: "Contact", id: columns.contactId };
  }
  return { _tag: "CalendarEvent", id: columns.calendarEventId };
};

const granteeOf = (columns: Columns) => {
  if (columns.granteeUserId !== null) {
    return { _tag: "Person", userId: columns.granteeUserId };
  }
  if (columns.granteeConversationId !== null) {
    return {
      _tag: "Conversation",
      conversationId: columns.granteeConversationId,
    };
  }
  return { _tag: "Organization" };
};

const GrantTarget = Schema.transform(
  Columns,
  Schema.Struct({ ref: ShareableRef, to: Grantee }),
  {
    strict: false,
    decode: (columns) => ({ ref: refOf(columns), to: granteeOf(columns) }),
    encode: ({ ref, to }) => ({
      mailThreadId: ref._tag === "MailThread" ? ref.id : null,
      contactId: ref._tag === "Contact" ? ref.id : null,
      calendarEventId: ref._tag === "CalendarEvent" ? ref.id : null,
      granteeUserId: to._tag === "Person" ? to.userId : null,
      granteeConversationId:
        to._tag === "Conversation" ? to.conversationId : null,
    }),
  }
);

export const granteeKey = (to: Grantee): string => {
  if (to._tag === "Person") {
    return to.userId;
  }
  return to._tag === "Conversation" ? to.conversationId : "";
};

export const StoredGrant = Schema.Struct({
  id: GrantId,
  organizationId: OrganizationId,
  ref: ShareableRef,
  to: Grantee,
  level: Level,
  grantedBy: Schema.NullOr(UserId),
  createdAt: Schema.DateFromSelf,
});
export type StoredGrant = typeof StoredGrant.Type;

const decodeTarget = Schema.decodeUnknown(GrantTarget);
const decodeStored = Schema.decodeUnknown(StoredGrant);
export const encodeTarget = Schema.encodeSync(GrantTarget);

export const toStoredGrant = (row: Columns & Record<string, unknown>) =>
  decodeTarget(row).pipe(
    Effect.flatMap((target) => decodeStored({ ...row, ...target })),
    Effect.orDie
  );
