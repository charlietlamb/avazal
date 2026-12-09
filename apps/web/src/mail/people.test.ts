import { describe, expect, test } from "bun:test";
import type { ThreadMessage } from "@avazal/schema/mail/ai";
import { MailMessageWireId } from "@avazal/schema/mail/wire-ids";
import {
  recipientLine,
  recipientsChanged,
  senderOrg,
  shortNames,
} from "@/mail/people";

const message = (overrides: Partial<ThreadMessage>): ThreadMessage => ({
  id: MailMessageWireId.make("m1"),
  from: "Maya Chen <maya@northbeam.vc>",
  fromEmail: "maya@northbeam.vc",
  to: "Charlie Lamb <charlie@avazal.com>",
  cc: "",
  sentAt: new Date(0),
  text: "",
  html: null,
  fromOwner: false,
  attachments: [],
  ...overrides,
});

describe("shortNames", () => {
  test("uses first names unless two people share one", () => {
    expect(
      shortNames([
        "Sam Patel",
        "Lena Fischer",
        "Sam Okafor",
        "Sam Patel",
        "ops@acme.example",
      ])
    ).toEqual([
      "Sam Patel",
      "Lena",
      "Sam Okafor",
      "Sam Patel",
      "ops@acme.example",
    ]);
  });
});

describe("senderOrg", () => {
  test("names the organisation from the sender's domain", () => {
    expect(senderOrg(message({}))).toBe("Northbeam");
    expect(senderOrg(message({ fromEmail: "lena@mail.harborpm.com" }))).toBe(
      "Harborpm"
    );
  });

  test("skips the owner and personal mailbox domains", () => {
    expect(senderOrg(message({ fromOwner: true }))).toBeNull();
    expect(senderOrg(message({ fromEmail: "alex@gmail.com" }))).toBeNull();
    expect(senderOrg(message({ fromEmail: "alex@outlook.com" }))).toBeNull();
  });
});

describe("recipientsChanged", () => {
  const first = message({});

  test("the first message has nothing to change from", () => {
    expect(recipientsChanged(undefined, first)).toBe(false);
  });

  test("a reply between the same people keeps the recipients", () => {
    const reply = message({
      from: "Charlie Lamb <charlie@avazal.com>",
      fromEmail: "charlie@avazal.com",
      fromOwner: true,
      to: "Maya Chen <maya@northbeam.vc>",
    });
    expect(recipientsChanged(first, reply)).toBe(false);
  });

  test("someone joining on cc changes them", () => {
    const widened = message({ cc: "Sam Patel <sam@avazal.com>" });
    expect(recipientsChanged(first, widened)).toBe(true);
  });
});

describe("recipientLine", () => {
  test("lists first names and calls the owner you", () => {
    const line = recipientLine(
      message({
        to: "Charlie Lamb <charlie@avazal.com>",
        cc: "Sam Patel <sam@avazal.com>",
      }),
      { email: "charlie@avazal.com" }
    );
    expect(line).toBe("to you, Sam");
  });
});
