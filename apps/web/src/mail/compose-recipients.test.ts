import { describe, expect, test } from "bun:test";
import {
  knownContacts,
  resolveRecipient,
  withRecipient,
} from "@/mail/compose-recipients";
import { createFixtureClient } from "@/mail/fixture-client";
import { FIXTURE_NOW, fixtureState } from "@/mail/fixtures";

const client = createFixtureClient(fixtureState(), () => FIXTURE_NOW);
const needsReply = await client.listThreads("needs-reply");
const known = knownContacts(needsReply, client.self);

const sam = { name: "Sam Patel", email: "sam@avazal.com" };
const maya = { name: "Maya Chen", email: "maya@northwind.vc" };

describe("knownContacts", () => {
  test("collects participants once each, without the user", () => {
    expect(known.map((contact) => contact.email)).toEqual([
      "maya@northwind.vc",
      "daniel@meridianfreight.com",
      "lena@meridianfreight.com",
      "sam@avazal.com",
      "priya@foundry.club",
      "marcus@lumenhealth.com",
      "sarah@harborpm.com",
    ]);
  });
});

describe("resolveRecipient", () => {
  test.each([
    ["Maya Chen", maya],
    ["maya", maya],
    ["  chen ", maya],
    ["MAYA@northwind.vc", maya],
    ["new@example.com", { name: "new@example.com", email: "new@example.com" }],
    ["Nobody", null],
    ["", null],
  ])("%p resolves to %p", (text, expected) => {
    expect(resolveRecipient(text, known)).toEqual(expected);
  });

  test("an ambiguous prefix resolves to nothing, a unique one to its contact", () => {
    expect(resolveRecipient("m", known)).toBeNull();
    expect(resolveRecipient("ma", known)).toBeNull();
    expect(resolveRecipient("mar", known)).toEqual({
      name: "Marcus Webb",
      email: "marcus@lumenhealth.com",
    });
  });
});

describe("withRecipient", () => {
  test("appends a new contact and ignores one already on the list", () => {
    expect(withRecipient([sam], maya)).toEqual([sam, maya]);
    expect(
      withRecipient([sam], { name: "Sam", email: "SAM@avazal.com" })
    ).toEqual([sam]);
  });
});
