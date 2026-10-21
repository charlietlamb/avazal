import { describe, expect, test } from "bun:test";
import {
  type KeyPress,
  recipientKeyAction,
  resolveRecipient,
  suggestionHighlight,
  suggestionMove,
  withRecipient,
} from "@/mail/compose-recipients";

const maya = { name: "Maya Chen", email: "maya@northbeam.vc" };

const known = [maya, { name: "Sam Ortiz", email: "sam@ortiz.test" }];

const press = (key: string, modifiers: Partial<KeyPress> = {}): KeyPress => ({
  key,
  altKey: false,
  ctrlKey: false,
  metaKey: false,
  shiftKey: false,
  ...modifiers,
});

describe("suggestionMove", () => {
  test("arrows step through suggestions and wrap at either end", () => {
    expect([
      suggestionMove(press("ArrowDown"), 0, 3),
      suggestionMove(press("ArrowDown"), 2, 3),
      suggestionMove(press("ArrowUp"), 0, 3),
      suggestionMove(press("ArrowUp"), null, 3),
      suggestionMove(press("ArrowDown"), null, 3),
    ]).toEqual([
      { kind: "highlight", index: 1 },
      { kind: "highlight", index: 0 },
      { kind: "highlight", index: 2 },
      { kind: "highlight", index: 2 },
      { kind: "highlight", index: 0 },
    ]);
  });

  test("Escape closes the list, and keys do nothing when nothing is suggested", () => {
    expect([
      suggestionMove(press("Escape"), 0, 2),
      suggestionMove(press("ArrowDown"), null, 0),
      suggestionMove(press("a"), 0, 2),
      suggestionMove(press("ArrowDown", { shiftKey: true }), 0, 2),
    ]).toEqual([{ kind: "close" }, null, null, null]);
  });
});

describe("suggestionHighlight", () => {
  test("highlights the top suggestion unless a full address is typed", () => {
    expect([
      suggestionHighlight("ma", 3),
      suggestionHighlight("ma", 0),
      suggestionHighlight("new@example.com", 2),
    ]).toEqual([0, null, null]);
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
