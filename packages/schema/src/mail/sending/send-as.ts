import { HttpApiSchema } from "@effect/platform";
import { Schema } from "effect";
import { MailAccountWireId } from "../wire-ids";
import { EmailAddress } from "./recipient";

export const SendAsAlias = Schema.Struct({
  email: EmailAddress,
  displayName: Schema.String,
  isDefault: Schema.Boolean,
  isPrimary: Schema.Boolean,
  signature: Schema.NullOr(Schema.String),
});
export type SendAsAlias = typeof SendAsAlias.Type;

export const SendAsAliases = Schema.NonEmptyArray(SendAsAlias);
export type SendAsAliases = typeof SendAsAliases.Type;

export const defaultAlias = (aliases: SendAsAliases): SendAsAlias =>
  aliases.find((alias) => alias.isDefault) ??
  aliases.find((alias) => alias.isPrimary) ??
  aliases[0];

export const ComposeSenders = Schema.Struct({
  accountId: MailAccountWireId.annotations({
    description:
      "The mailbox the aliases belong to, an id from mailboxes_list.",
  }),
  aliases: SendAsAliases,
});
export type ComposeSenders = typeof ComposeSenders.Type;

export class InvalidSender extends Schema.TaggedError<InvalidSender>()(
  "InvalidSender",
  {
    message: Schema.optionalWith(Schema.String, {
      default: () => "That From address is not one of your Gmail aliases",
    }),
    email: Schema.String,
  },
  HttpApiSchema.annotations({ status: 422 })
) {}
