import { describe, expect, test } from "bun:test";
import { EmailAddress } from "@avazal/schema/mail/sending/recipient";
import type {
  SendAsAlias,
  SendAsAliases,
} from "@avazal/schema/mail/sending/send-as";
import {
  aliasLabel,
  chosenAlias,
  showsFromPicker,
} from "@/mail/compose/recipients/send-as";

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

const PRIMARY = alias("charlie@avazal.com", { isPrimary: true });
const SALES = alias("sales@avazal.com", {
  displayName: "Avazal Sales",
  isDefault: true,
});
const ALIASES: SendAsAliases = [PRIMARY, SALES];

describe("send-as picker", () => {
  test("labels an alias by display name and address, or address alone", () => {
    expect(ALIASES.map(aliasLabel)).toEqual([
      "charlie@avazal.com",
      "Avazal Sales <sales@avazal.com>",
    ]);
  });

  test("an unset or unknown From shows the default alias", () => {
    expect(
      [null, "gone@avazal.com", "charlie@avazal.com"].map(
        (from): string => chosenAlias(ALIASES, from).email
      )
    ).toEqual(["sales@avazal.com", "sales@avazal.com", "charlie@avazal.com"]);
  });

  test("the picker only shows with more than one alias", () => {
    expect([undefined, [PRIMARY], ALIASES].map(showsFromPicker)).toEqual([
      false,
      false,
      true,
    ]);
  });
});
