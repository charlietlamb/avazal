import { describe, expect, test } from "bun:test";
import type {
  ContactId,
  ContactSummary,
} from "@avazal/schema/contacts/contacts";
import {
  contactsMatching,
  withServerMatches,
} from "@/contacts/contact-matches";

const contact = (
  name: string,
  email: string,
  lastInteractionAt: Date | null = null
): ContactSummary => ({
  id: email as ContactId,
  name,
  email,
  photoUrl: null,
  company: null,
  title: null,
  strength: "good",
  pinned: false,
  lastInteractionAt,
});

describe("contactsMatching", () => {
  test("ranks an address or name prefix first, then the most recent", () => {
    const contacts = [
      contact("Sam Lee", "slee@acme.com", new Date("2026-10-01")),
      contact("Alex Sampson", "alex@acme.com"),
      contact("Sam Ortiz", "sam@ortiz.dev", new Date("2026-11-01")),
    ];
    expect(contactsMatching("sam")(contacts).map(({ email }) => email)).toEqual(
      ["sam@ortiz.dev", "slee@acme.com", "alex@acme.com"]
    );
  });

  test("suggests nothing for an empty field", () => {
    expect(contactsMatching(" ")([contact("Sam", "sam@acme.com")])).toEqual([]);
  });
});

describe("withServerMatches", () => {
  test("appends unseen server matches after the local ones", () => {
    expect(
      withServerMatches(
        [{ name: "Sam Lee", email: "slee@acme.com" }],
        [
          { name: "Sam Lee", email: "slee@acme.com" },
          { name: "Sam Lee", email: "sam.lee@home.net" },
          { name: "Jo", email: "jo@acme.com" },
        ],
        "sam"
      ).map(({ email }) => email)
    ).toEqual(["slee@acme.com", "sam.lee@home.net"]);
  });
});
