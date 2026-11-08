import { describe, expect, test } from "bun:test";
import { EmailAddress } from "@avazal/schema/mail/sending/recipient";
import {
  defaultAlias,
  type SendAsAlias,
  type SendAsAliases,
} from "@avazal/schema/mail/sending/send-as";
import { Option } from "effect";
import {
  aliasSender,
  chooseAlias,
  replyAlias,
} from "../../src/domain/outbox/send-as";
import type { RecipientMessage } from "../../src/domain/replies/reply-recipients";

const alias = (
  email: string,
  overrides: Partial<SendAsAlias> = {}
): SendAsAlias => ({
  email: EmailAddress.make(email),
  displayName: "",
  isDefault: false,
  isPrimary: false,
  signature: null,
  ...overrides,
});

const PRIMARY = alias("olive@acme.test", {
  isPrimary: true,
  signature: "Olive\nAcme",
});
const SALES = alias("sales@acme.test", {
  displayName: "Acme Sales",
  isDefault: true,
  signature: "Acme Sales team",
});
const PERSONAL = alias("olive@home.example", { displayName: "Olive O." });

const inbound = (overrides: Partial<RecipientMessage>): RecipientMessage => ({
  fromAddress: "Maya <maya@fund.example>",
  toAddress: "olive@acme.test",
  ccAddress: "",
  fromOwner: false,
  headers: {},
  ...overrides,
});

describe("defaultAlias", () => {
  test("the default alias carries the signature", () => {
    const aliases: SendAsAliases = [PRIMARY, SALES, PERSONAL];
    expect(defaultAlias(aliases).signature).toBe("Acme Sales team");
  });

  test("falls back to the primary when no alias is default", () => {
    expect(defaultAlias([PERSONAL, PRIMARY]).signature).toBe("Olive\nAcme");
  });
});

describe("replyAlias", () => {
  test("answers from the alias the latest inbound was sent to", () => {
    expect(
      replyAlias(
        [PRIMARY, SALES, PERSONAL],
        [
          inbound({ toAddress: "olive@acme.test" }),
          inbound({ toAddress: "Olive <OLIVE@home.example>" }),
        ]
      ).email
    ).toBe(EmailAddress.make("olive@home.example"));
  });

  test("matches an alias that was only in Cc", () => {
    expect(
      replyAlias(
        [PRIMARY, SALES, PERSONAL],
        [
          inbound({
            toAddress: "team@fund.example",
            ccAddress: "olive@acme.test",
          }),
        ]
      ).email
    ).toBe(EmailAddress.make("olive@acme.test"));
  });

  test("uses the default alias when the mail was not addressed to any alias", () => {
    expect(
      replyAlias(
        [PRIMARY, SALES],
        [inbound({ toAddress: "list@groups.example" })]
      ).email
    ).toBe(EmailAddress.make("sales@acme.test"));
  });
});

describe("chooseAlias", () => {
  test("no choice means the default alias, a choice must be a known alias", () => {
    const aliases: SendAsAliases = [PRIMARY, SALES];
    expect(chooseAlias(aliases, null)).toEqual(Option.some(SALES));
    expect(chooseAlias(aliases, EmailAddress.make("olive@acme.test"))).toEqual(
      Option.some(PRIMARY)
    );
    expect(
      chooseAlias(aliases, EmailAddress.make("olive@home.example"))
    ).toEqual(Option.none());
  });
});

describe("aliasSender", () => {
  test("uses the alias display name, else the owner's name", () => {
    expect(aliasSender(SALES, "Olive Owner")).toEqual({
      email: EmailAddress.make("sales@acme.test"),
      name: "Acme Sales",
    });
    expect(aliasSender(PRIMARY, "Olive Owner")).toEqual({
      email: EmailAddress.make("olive@acme.test"),
      name: "Olive Owner",
    });
    expect(aliasSender(PRIMARY, undefined)).toEqual({
      email: EmailAddress.make("olive@acme.test"),
    });
  });
});
