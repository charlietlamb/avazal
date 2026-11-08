import { describe, expect, test } from "bun:test";
import type { KeyPress } from "@/lib/input/modifier-keys";
import {
  recipientKeyAction,
  resolveRecipient,
  suggestionHighlight,
  suggestionMove,
  withRecipient,
} from "@/mail/compose/compose-recipients";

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
  const mark = { name: "Mark Ames", email: "mark@ames.test" };

  test("highlights a suggestion only when the typed text picks out exactly one", () => {
    expect([
      suggestionHighlight("sam", known),
      suggestionHighlight("Maya Chen", known),
      suggestionHighlight("ortiz", known),
      suggestionHighlight("maya@north", known),
    ]).toEqual([1, 0, 1, 0]);
  });

  test("a partial name that fits several contacts highlights nothing, so Enter never guesses", () => {
    expect([
      suggestionHighlight("ma", [maya, mark]),
      suggestionHighlight("zed", known),
      suggestionHighlight("ma", []),
      suggestionHighlight("", known),
    ]).toEqual([null, null, null, null]);
  });

  test("a full address highlights nothing so Enter commits what was typed", () => {
    expect(suggestionHighlight("maya@northbeam.vc", known)).toBeNull();
  });
});

describe("Tab", () => {
  test("takes the highlighted suggestion, or the top one when none is highlighted", () => {
    expect([
      suggestionMove(press("Tab"), 2, 3),
      suggestionMove(press("Tab"), null, 3),
      suggestionMove(press("Tab"), null, 0),
      suggestionMove(press("Tab", { shiftKey: true }), null, 3),
    ]).toEqual([
      { kind: "choose", index: 2 },
      { kind: "choose", index: 0 },
      null,
      null,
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

  test("Enter on a partial name that fits several contacts commits nothing, but a typed address goes in as written", () => {
    const both = [maya, { name: "Mark Ames", email: "mark@ames.test" }];
    expect([
      recipientKeyAction(press("Enter"), "ma", [], both),
      recipientKeyAction(press("Enter"), "ma@new.test", [], both),
    ]).toEqual([
      { kind: "reject" },
      { kind: "set", recipients: ["ma@new.test"] },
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
