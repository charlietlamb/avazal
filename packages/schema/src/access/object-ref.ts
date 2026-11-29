import { Schema } from "effect";
import { ConversationId } from "../chat/ids";
import { ContactId } from "../contacts/contacts";
import { UserId } from "../principal";
import { CalendarEventId, MailThreadId } from "../refs/object-summary";

export const GuardedKind = Schema.Literal(
  "MailThread",
  "Contact",
  "CalendarEvent",
  "ChatConversation"
);
export type GuardedKind = typeof GuardedKind.Type;

const ref = <K extends GuardedKind, I extends Schema.Schema.Any>(
  kind: K,
  id: I
) => Schema.TaggedStruct(kind, { id });

export const MailThreadRef = ref("MailThread", MailThreadId);
export const ContactRef = ref("Contact", ContactId);
export const CalendarEventRef = ref("CalendarEvent", CalendarEventId);
export const ChatConversationRef = ref("ChatConversation", ConversationId);

export const ShareableRef = Schema.Union(
  MailThreadRef,
  ContactRef,
  CalendarEventRef
);
export type ShareableRef = typeof ShareableRef.Type;

export const GuardedRef = Schema.Union(ShareableRef, ChatConversationRef);
export type GuardedRef = typeof GuardedRef.Type;

export type RefOf<K extends GuardedKind> = Extract<GuardedRef, { _tag: K }>;
export type IdOf<K extends GuardedKind> = RefOf<K>["id"];

export const Grantee = Schema.Union(
  Schema.TaggedStruct("Person", { userId: UserId }),
  Schema.TaggedStruct("Conversation", { conversationId: ConversationId }),
  Schema.TaggedStruct("Organization", {})
);
export type Grantee = typeof Grantee.Type;
