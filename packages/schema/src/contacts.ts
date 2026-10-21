import { Schema } from "effect";

export const ContactId = Schema.TemplateLiteral("cnt_", Schema.String).pipe(
  Schema.brand("ContactId")
);
export type ContactId = typeof ContactId.Type;

export const Strength = Schema.Literal("strong", "good", "weak", "none");
export type Strength = typeof Strength.Type;

const occurrence = {
  at: Schema.Date,
  address: Schema.String,
  sourceId: Schema.String,
};

const emailOccurrence = { ...occurrence, threadId: Schema.String };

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
