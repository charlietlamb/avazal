import { describe, expect, test } from "bun:test";
import { Either, Schema } from "effect";
import { ComposeFields } from "../../../src/mail/ai";
import {
  EmailAddress,
  formatAddress,
  parseAddress,
  parseAddressList,
  Recipient,
  RecipientInput,
} from "../../../src/mail/sending/recipient";

const decodeInput = Schema.decodeUnknownEither(RecipientInput);
const outcome = (input: unknown) =>
  Either.match(decodeInput(input), {
    onLeft: () => "invalid",
    onRight: (recipient) => recipient,
  });

describe("lenient address parsing", () => {
  test("parses a quoted display name and lowercases the address", () => {
    expect(parseAddress('"Maya, Fund" <Maya@Fund.Example>')).toEqual({
      email: "maya@fund.example",
      name: "Maya, Fund",
    });
    expect(parseAddress(" bo@x.example ")).toEqual({ email: "bo@x.example" });
    expect(parseAddress("<bo@x.example>")).toEqual({ email: "bo@x.example" });
  });

  test("splits a list on commas outside quotes", () => {
    expect(
      parseAddressList('"Lee, Ann" <ann@x.example>, bo@x.example')
    ).toEqual([
      { email: "ann@x.example", name: "Lee, Ann" },
      { email: "bo@x.example" },
    ]);
    expect(parseAddressList("")).toEqual([]);
  });

  test("formats a name with specials in quotes and a bare address as is", () => {
    expect(
      [
        { email: "jo@x.example", name: "Doe, Jo" },
        { email: "ada@x.example", name: "Ada Lovelace" },
        { email: "bo@x.example" },
        { email: "q@x.example", name: 'Say "hi"' },
      ].map(formatAddress)
    ).toEqual([
      '"Doe, Jo" <jo@x.example>',
      "Ada Lovelace <ada@x.example>",
      "bo@x.example",
      "\"Say 'hi'\" <q@x.example>",
    ]);
  });
});

describe("EmailAddress and Recipient", () => {
  test("trims and lowercases a valid address", () => {
    expect(Schema.decodeUnknownSync(EmailAddress)("  Ada@Example.COM ")).toBe(
      EmailAddress.make("ada@example.com")
    );
  });

  test("rejects anything that is not one address", () => {
    expect(
      [
        "",
        "not an email",
        "ada@example",
        "a@b.com, c@d.com",
        "ada@@example.com",
        "x@example.com\r\nBcc: y@example.com",
        "<ada@example.com>",
      ].map((value) =>
        Either.isLeft(Schema.decodeUnknownEither(EmailAddress)(value))
      )
    ).toEqual([true, true, true, true, true, true, true]);
  });

  test("keeps an optional display name", () => {
    expect(
      Schema.decodeUnknownSync(Recipient)({
        email: "Ada@Example.com",
        name: "Ada",
      })
    ).toEqual({ email: EmailAddress.make("ada@example.com"), name: "Ada" });
  });
});

describe("RecipientInput", () => {
  test("decodes a display name, a quoted name, and a bare address", () => {
    expect(
      [
        "Ada Lovelace <Ada@Example.com>",
        '"Last, First" <first@example.co.uk>',
        " grace@example.com ",
      ].map(outcome)
    ).toEqual([
      { email: EmailAddress.make("ada@example.com"), name: "Ada Lovelace" },
      {
        email: EmailAddress.make("first@example.co.uk"),
        name: "Last, First",
      },
      { email: EmailAddress.make("grace@example.com") },
    ]);
  });

  test("fails on an invalid address, a list, or a header injection", () => {
    expect(
      [
        "not an email",
        "Ada <ada@example>",
        "a@b.com, c@d.com",
        "x@example.com\r\nBcc: y@example.com",
        "",
      ].map(outcome)
    ).toEqual(["invalid", "invalid", "invalid", "invalid", "invalid"]);
  });

  test("encodes back to the wire string", () => {
    expect(
      Schema.encodeSync(Schema.Array(RecipientInput))([
        { email: EmailAddress.make("jo@example.com"), name: "Doe, Jo" },
        { email: EmailAddress.make("ada@example.com") },
      ])
    ).toEqual(['"Doe, Jo" <jo@example.com>', "ada@example.com"]);
  });

  test("ComposeFields decodes recipient strings and encodes them back", () => {
    const wire = {
      to: ["Ada <ADA@example.com>"],
      cc: [],
      bcc: ["audit@example.com"],
      subject: "Plans",
      body: "See you.",
    };
    const decoded = Schema.decodeUnknownSync(ComposeFields)(wire);

    expect(decoded.to).toEqual([
      { email: EmailAddress.make("ada@example.com"), name: "Ada" },
    ]);
    expect(Schema.encodeSync(ComposeFields)(decoded)).toEqual({
      ...wire,
      from: null,
      to: ["Ada <ada@example.com>"],
      attachments: [],
    });
    expect(
      Schema.decodeUnknownSync(ComposeFields)({
        ...wire,
        from: " Sales@Example.com ",
      }).from
    ).toBe(EmailAddress.make("sales@example.com"));
    expect(
      Either.isLeft(
        Schema.decodeUnknownEither(ComposeFields)({ ...wire, cc: ["nobody"] })
      )
    ).toBe(true);
  });
});
