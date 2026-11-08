import { describe, expect, test } from "bun:test";
import { MessageId } from "@avazal/mail/domain/mime/outgoing";
import { EmailAddress } from "@avazal/schema/mail/sending/recipient";
import {
  type AddressedCompose,
  composeMessage,
} from "../../src/domain/compose/compose-message";

const recipient = (email: string, name?: string) => ({
  email: EmailAddress.make(email),
  ...(name === undefined ? {} : { name }),
});

const FROM = recipient("olive@acme.test", "Olive Owner");
const MESSAGE_ID = MessageId.make("<mmid_1@acme.test>");

const fields = (overrides: Partial<AddressedCompose>): AddressedCompose => ({
  to: [recipient("ada@example.com")],
  cc: [],
  bcc: [],
  subject: "Hello",
  body: "Body",
  attachments: [],
  ...overrides,
});

describe("composeMessage", () => {
  test("addresses every recipient, trims the subject, and appends the signature", () => {
    expect(
      composeMessage(
        fields({
          to: [
            recipient("jo@example.com", "Doe, Jo"),
            recipient("ada@example.com"),
          ],
          bcc: [recipient("audit@example.com")],
          subject: "  Plans  ",
          body: "See you there.\n\n",
        }),
        { from: FROM, messageId: MESSAGE_ID, signature: "Olive\nAcme" }
      )
    ).toEqual({
      from: FROM,
      to: [
        recipient("jo@example.com", "Doe, Jo"),
        recipient("ada@example.com"),
      ],
      cc: [],
      bcc: [recipient("audit@example.com")],
      subject: "Plans",
      body: { text: "See you there.\n\n-- \nOlive\nAcme" },
      messageId: MESSAGE_ID,
      attachments: [],
    });
  });

  test("sends the body as written without a signature", () => {
    expect(
      composeMessage(fields({ cc: [recipient("grace@example.com")] }), {
        from: FROM,
        messageId: MESSAGE_ID,
        signature: null,
      })
    ).toEqual({
      from: FROM,
      to: [recipient("ada@example.com")],
      cc: [recipient("grace@example.com")],
      bcc: [],
      subject: "Hello",
      body: { text: "Body" },
      messageId: MESSAGE_ID,
      attachments: [],
    });
  });
});
