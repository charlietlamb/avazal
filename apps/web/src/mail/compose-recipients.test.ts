import { describe, expect, test } from "bun:test";
import type { InboxPage } from "@avazal/schema/mail";
import { NO_EDITS } from "@/components/dev/mail-fixture-edits";
import { fixtureDetails, fixtureInbox } from "@/components/dev/mail-fixtures";
import {
  type KeyPress,
  knownContacts,
  recipientKeyAction,
  resolveRecipient,
  withRecipient,
} from "@/mail/compose-recipients";

const page = (): InboxPage => {
  const inbox = fixtureInbox("default", { tab: "needs_reply" }, NO_EDITS);
  if (inbox.status !== "ready") {
    throw new Error("the default fixture is ready");
  }
  return inbox.page;
};

const known = knownContacts({
  pages: [page()],
  details: fixtureDetails(NO_EDITS),
});

const maya = { name: "Maya Chen", email: "maya@northbeam.vc" };

const press = (key: string, modifiers: Partial<KeyPress> = {}): KeyPress => ({
  key,
  altKey: false,
  ctrlKey: false,
  metaKey: false,
  shiftKey: false,
  ...modifiers,
});

describe("knownContacts", () => {
  test("collects people from every loaded page and thread once, without the user", () => {
    const emails = known.map((contact) => contact.email);
    expect(emails.slice(0, 3)).toEqual([
      "maya@northbeam.vc",
      "daniel@harborpm.com",
      "priya@foundry.co",
    ]);
    expect([
      emails.includes("charlie@avazal.com"),
      new Set(emails).size === emails.length,
    ]).toEqual([false, true]);
  });

  test("leaves the user out whatever the case of their address", () => {
    const shouting = {
      ...page(),
      mailboxes: [
        {
          id: "macc_charlie",
          email: "MAYA@Northbeam.vc",
          status: "Live",
          statusReason: null,
          sorting: null,
        },
      ],
    };
    expect(
      knownContacts({ pages: [shouting], details: [] }).some(
        (contact) => contact.email === "maya@northbeam.vc"
      )
    ).toBe(false);
  });
});

describe("knownContacts from server thread details", () => {
  test("reads a sender from its email, not its display name", () => {
    const detail = fixtureDetails(NO_EDITS)[0];
    if (!detail) {
      throw new Error("the fixtures have a thread");
    }
    const message = detail.messages[0];
    if (!message) {
      throw new Error("the fixture thread has a message");
    }
    const contacts = knownContacts({
      pages: [],
      details: [
        {
          ...detail,
          messages: [
            {
              ...message,
              from: "Maya Chen",
              fromEmail: "Maya@Northbeam.vc",
              to: "",
              cc: "",
            },
          ],
        },
      ],
    });
    expect([contacts, resolveRecipient("Maya", contacts)]).toEqual([
      [maya],
      maya,
    ]);
  });
});

describe("resolveRecipient", () => {
  test.each([
    ["Maya Chen", maya],
    ["maya", maya],
    ["  chen ", maya],
    ["MAYA@northbeam.vc", maya],
    ["new@example.com", { name: "new", email: "new@example.com" }],
    ["new@example.com,", { name: "new", email: "new@example.com" }],
    ["a@b.com, c@d.com", null],
    ["Nobody", null],
    ["", null],
  ])("%p resolves to %p", (text, expected) => {
    expect(resolveRecipient(text, known)).toEqual(expected);
  });

  test("a name two contacts share resolves to nobody", () => {
    const twins = [
      { name: "Sam Lee", email: "sam@one.test" },
      { name: "Sam Lee", email: "sam@two.test" },
      { name: "Sam Leeds", email: "leeds@three.test" },
    ];
    expect([
      resolveRecipient("sam lee", twins),
      resolveRecipient("leeds", twins),
    ]).toEqual([null, { name: "Sam Leeds", email: "leeds@three.test" }]);
  });
});

describe("withRecipient", () => {
  test("appends a formatted contact and ignores one already listed in any case", () => {
    expect([
      withRecipient(["sam@avazal.com"], maya),
      withRecipient(["Maya Chen <maya@northbeam.vc>"], {
        name: "Maya",
        email: "MAYA@northbeam.vc",
      }),
    ]).toEqual([
      ["sam@avazal.com", "Maya Chen <maya@northbeam.vc>"],
      ["Maya Chen <maya@northbeam.vc>"],
    ]);
  });
});

describe("recipientKeyAction", () => {
  test("plain Enter commits a known name or address and rejects an unknown one", () => {
    expect([
      recipientKeyAction(press("Enter"), "maya", [], known),
      recipientKeyAction(press("Enter"), "Nobody", [], known),
    ]).toEqual([
      { kind: "set", recipients: ["Maya Chen <maya@northbeam.vc>"] },
      { kind: "reject" },
    ]);
  });

  test("Meta+Enter and Ctrl+Enter leave the typed address for the send command", () => {
    expect([
      recipientKeyAction(press("Enter", { metaKey: true }), "maya", [], known),
      recipientKeyAction(
        press("Enter", { ctrlKey: true }),
        "Nobody",
        [],
        known
      ),
    ]).toEqual([{ kind: "ignore" }, { kind: "ignore" }]);
  });

  test("Backspace in an empty field removes the last recipient", () => {
    expect(
      recipientKeyAction(press("Backspace"), "", ["a@x.test", "b@x.test"], [])
    ).toEqual({ kind: "set", recipients: ["a@x.test"] });
  });
});
