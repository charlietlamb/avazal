import { describe, expect, test } from "bun:test";
import type { ComposeFields } from "@avazal/schema/mail-ai";
import { checkRecipients, composeMessage } from "../src/domain/compose-message";

const fields = (overrides: Partial<ComposeFields>): ComposeFields => ({
  to: [],
  cc: [],
  bcc: [],
  subject: "Hello",
  body: "Body",
  ...overrides,
});

describe("checkRecipients", () => {
  test("accepts bare and named addresses in every field", () => {
    expect(
      checkRecipients(
        fields({
          to: ["Ada Lovelace <Ada@Example.com>"],
          cc: ["grace@example.co.uk"],
          bcc: ['"Doe, Jo" <jo@example.com>'],
        })
      )
    ).toEqual({ _tag: "Valid" });
    expect(checkRecipients(fields({ bcc: ["audit@example.com"] }))).toEqual({
      _tag: "Valid",
    });
  });

  test("rejects a draft with no recipients", () => {
    expect(checkRecipients(fields({}))).toEqual({
      _tag: "Invalid",
      invalid: [],
    });
  });

  test("lists every entry that is not one valid address", () => {
    expect(
      checkRecipients(
        fields({
          to: ["ada@example.com", "not an email", ""],
          cc: ["a@b.com, c@d.com"],
          bcc: ["Ada <ada@example>", "x@example.com\r\nBcc: y@example.com"],
        })
      )
    ).toEqual({
      _tag: "Invalid",
      invalid: [
        "not an email",
        "",
        "a@b.com, c@d.com",
        "Ada <ada@example>",
        "x@example.com\r\nBcc: y@example.com",
      ],
    });
  });
});

describe("composeMessage", () => {
  test("formats each recipient header and appends the signature", () => {
    expect(
      composeMessage(
        fields({
          to: ["Doe, Jo <JO@example.com>", "ada@example.com"],
          bcc: ["audit@example.com"],
          subject: "  Plans  ",
          body: "See you there.\n\n",
        }),
        "Olive\nAcme"
      )
    ).toEqual({
      to: '"Doe, Jo" <jo@example.com>, ada@example.com',
      bcc: "audit@example.com",
      subject: "Plans",
      text: "See you there.\n\n-- \nOlive\nAcme",
    });
  });

  test("leaves out empty cc and bcc and sends the body as written without a signature", () => {
    expect(
      composeMessage(
        fields({ to: ["ada@example.com"], cc: ["grace@example.com"] }),
        null
      )
    ).toEqual({
      to: "ada@example.com",
      cc: "grace@example.com",
      subject: "Hello",
      text: "Body",
    });
  });
});
