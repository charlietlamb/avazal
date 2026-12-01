import { Schema } from "effect";
import { PrefixedId } from "../ids/prefixed-id";

export const ContactId = PrefixedId("cnt_", "ContactId", "Contact");
export type ContactId = typeof ContactId.Type;

export const Strength = Schema.Literal("strong", "good", "weak", "none");
export type Strength = typeof Strength.Type;

const occurrence = {
  at: Schema.Date,
  address: Schema.String,
  sourceId: Schema.String.annotations({
    description: "The email or calendar event the interaction came from.",
  }),
};

const emailOccurrence = {
  ...occurrence,
  threadId: Schema.String.annotations({
    description: "The email thread, the threadId threads_get takes.",
  }),
};

export const Interaction = Schema.Union(
  Schema.TaggedStruct("EmailSent", emailOccurrence),
  Schema.TaggedStruct("EmailReceived", emailOccurrence),
  Schema.TaggedStruct("Replied", {
    ...emailOccurrence,
    latencyMinutes: Schema.Int.pipe(Schema.nonNegative()),
  }),
  Schema.TaggedStruct("Met", occurrence)
);
export type Interaction = typeof Interaction.Type;
export type InteractionKind = Interaction["_tag"];

export const ContactSuggestion = Schema.Struct({
  id: ContactId,
  name: Schema.String,
  email: Schema.String,
});
export type ContactSuggestion = typeof ContactSuggestion.Type;

export const ContactSummary = Schema.Struct({
  id: ContactId,
  name: Schema.String,
  email: Schema.String,
  photoUrl: Schema.NullOr(Schema.String),
  company: Schema.NullOr(Schema.String),
  title: Schema.NullOr(Schema.String),
  strength: Strength,
  pinned: Schema.Boolean,
  lastInteractionAt: Schema.NullOr(Schema.Date),
});
export type ContactSummary = typeof ContactSummary.Type;

export const ContactThread = Schema.Struct({
  id: Schema.String.annotations({
    description:
      "An email thread with the contact, the threadId threads_get takes. From contacts_get.",
  }),
  subject: Schema.String,
  lastMessageAt: Schema.Date,
});
export type ContactThread = typeof ContactThread.Type;

export const ContactMeeting = Schema.Struct({
  title: Schema.NullOr(Schema.String),
  at: Schema.Date,
});
export type ContactMeeting = typeof ContactMeeting.Type;

export const ContactDetail = Schema.Struct({
  ...ContactSummary.fields,
  emails: Schema.Array(Schema.String),
  typicalReplyHours: Schema.NullOr(Schema.Number),
  lastEmailedAt: Schema.NullOr(Schema.Date),
  lastMetAt: Schema.NullOr(Schema.Date),
  nextMeetingAt: Schema.NullOr(Schema.Date),
  threads: Schema.Array(ContactThread),
  meetings: Schema.Array(ContactMeeting),
});
export type ContactDetail = typeof ContactDetail.Type;

export const ContactPatch = Schema.Struct({
  pinned: Schema.optional(Schema.Boolean),
  hidden: Schema.optional(Schema.Boolean),
  nameOverride: Schema.optional(
    Schema.NullOr(Schema.String.pipe(Schema.maxLength(200)))
  ),
});
export type ContactPatch = typeof ContactPatch.Type;
