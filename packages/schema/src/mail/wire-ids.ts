import { Schema } from "effect";

export const MailAccountWireId = Schema.String.pipe(
  Schema.brand("MailAccountId")
);
export type MailAccountWireId = typeof MailAccountWireId.Type;

export const MailMessageWireId = Schema.String.pipe(
  Schema.brand("MailMessageId")
);
export type MailMessageWireId = typeof MailMessageWireId.Type;

export const MailThreadWireId = Schema.String.pipe(
  Schema.brand("MailThreadId")
);
export type MailThreadWireId = typeof MailThreadWireId.Type;
