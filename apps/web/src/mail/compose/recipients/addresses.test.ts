import { describe, expect, test } from "bun:test";
import { resolveRecipient } from "@/mail/compose/compose-recipients";
import {
  parseAddress,
  parseAddressList,
} from "@/mail/compose/recipients/addresses";

describe("parseAddress follows @avazal/schema/recipient", () => {
  test.each<[string, string, string]>([
    ["a bare address", "sam@avazal.com", "sam"],
    ["a display name", "Sam Lee <Sam@Avazal.com>", "Sam Lee"],
    [
      "a quoted name with a comma",
      '"Ortiz, Daniel" <d@h.com>',
      "Ortiz, Daniel",
    ],
    ["an empty name", '"" <ann@x.co>', "ann"],
    ["single quotes, kept (was Ann)", "'Ann' <ann@x.co>", "'Ann'"],
    ["a stray opening quote, kept (was Ann)", '"Ann <ann@x.co>', '"Ann'],
    ["a stray closing quote, kept (was Ann)", 'Ann" <ann@x.co>', 'Ann"'],
  ])("%s", (_, raw, name) => {
    expect(parseAddress(raw).name).toBe(name);
  });
});

describe("parseAddressList follows the server's list split", () => {
  test("keeps a quoted comma inside one name", () => {
    expect(
      parseAddressList('a@x.co, "B, C" <b@y.co>, c@z.co').map(
        (address) => address.email
      )
    ).toEqual(["a@x.co", "b@y.co", "c@z.co"]);
  });

  test("splits past a stray quote (was one address)", () => {
    expect(
      parseAddressList('"Ann, a@x.co, b@y.co').map((address) => address.email)
    ).toEqual(['"ann', "a@x.co", "b@y.co"]);
  });
});

describe("a typed recipient becomes a chip only when the server accepts it", () => {
  test.each<[string, string, boolean]>([
    ["a plain address", "a@b.co", true],
    ["a named address", "Sam <sam@x.co>", true],
    ["no top-level domain", "a@x", false],
    ["a trailing dot (was accepted)", "a@x.co.", false],
    ["a quote in the local part (was accepted)", 'a"b@x.co', false],
    ["brackets in the local part (was accepted)", "(a)@x.co", false],
    ["a colon in the local part (was accepted)", "a:b@x.co", false],
  ])("%s", (_, typed, chip) => {
    expect(resolveRecipient(typed, []) !== null).toBe(chip);
  });
});
