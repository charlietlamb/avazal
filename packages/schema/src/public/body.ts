import { Schema } from "effect";
import type { Member } from "../chat/chat";
import { plainRichText, RichText } from "../chat/messages/rich-text";
import { richTextMarkdown } from "../chat/messages/rich-text-markdown";

export const Body = Schema.Struct({
  text: Schema.optional(Schema.NonEmptyString).annotations({
    description: "Plain text. Use this or content.",
  }),
  content: Schema.optional(RichText).annotations({
    description: "Rich text blocks. Use this or text.",
  }),
});
export type Body = typeof Body.Type;

const hasBody = (body: Body) =>
  body.text !== undefined || body.content !== undefined;

export const withBody = <A extends Body, I, R>(
  schema: Schema.Schema<A, I, R>
) =>
  schema.pipe(
    Schema.filter(hasBody, { message: () => "Pass text or content" })
  );

export const contentOf = (body: Body): RichText =>
  body.content ?? plainRichText(body.text ?? "");

export const optionalContentOf = (body: Body): RichText | null =>
  hasBody(body) ? contentOf(body) : null;

export const markdownWith = (members: readonly Member[]) => {
  const names = new Map(
    members.map((member) => [member.externalId, member.name])
  );
  return (content: RichText) =>
    richTextMarkdown(content, (id) => names.get(id));
};
