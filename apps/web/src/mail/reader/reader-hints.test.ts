import { describe, expect, test } from "bun:test";
import { keysOf } from "@/keyboard/keyboard-store";
import { footerHints, type ReaderMode } from "@/mail/reader/reader-hints";

const thread = (
  overrides: Partial<Extract<ReaderMode, { kind: "thread" }>>
): ReaderMode => ({
  kind: "thread",
  composing: false,
  draft: "none",
  followUp: false,
  inDrafts: false,
  tab: "needs_reply",
  ...overrides,
});

const read = (mode: ReaderMode) => {
  const hints = footerHints(mode);
  const line = (side: typeof hints.start) =>
    side.map(
      (hint) =>
        `${hint.shortcuts.map((id) => keysOf(id)[0]).join(" ")} ${hint.label}`
    );
  return [line(hints.start), line(hints.end)];
};

const BROWSE = ["k j Previous / next", "escape Back"];

describe("footerHints", () => {
  test("a thread without a draft offers Done and Reply", () => {
    expect(read(thread({}))).toEqual([["e Done", "r Reply"], BROWSE]);
  });

  test("a draft with gaps in Drafts offers Fill gap and Discard", () => {
    expect(read(thread({ draft: "gaps", inDrafts: true }))).toEqual([
      ["tab Fill gap", "mod+backspace Discard"],
      BROWSE,
    ]);
  });

  test("a ready draft offers Send, Schedule and Done", () => {
    expect(read(thread({ draft: "ready" }))).toEqual([
      ["mod+enter Send", "s Schedule", "e Done"],
      BROWSE,
    ]);
  });

  test("a filled draft in Drafts swaps Done for Discard", () => {
    expect(read(thread({ draft: "ready", inDrafts: true }))).toEqual([
      ["mod+enter Send", "s Schedule", "mod+backspace Discard"],
      BROWSE,
    ]);
  });

  test("an automated email offers Done and Forward", () => {
    expect(read(thread({ tab: "updates" }))).toEqual([
      ["e Done", "f Forward"],
      BROWSE,
    ]);
  });

  test("a thread waiting on a reply offers Reply in any tab", () => {
    expect(read(thread({ tab: "other", followUp: true }))).toEqual([
      ["e Done", "r Reply"],
      BROWSE,
    ]);
  });

  test("typing in the draft hides Schedule and Discard", () => {
    expect(read(thread({ draft: "ready", composing: true }))).toEqual([
      ["mod+enter Send"],
      ["escape Close"],
    ]);
  });

  test("loading, error, scheduled and compose", () => {
    expect([
      read({ kind: "loading", tab: "needs_reply" }),
      read({ kind: "error" }),
      read({ kind: "scheduled" }),
      read({ kind: "compose" }),
    ]).toEqual([
      [["e Done", "r Reply"], BROWSE],
      [["e Done"], BROWSE],
      [
        ["mod+enter Send now", "s Reschedule", "mod+backspace Cancel send"],
        BROWSE,
      ],
      [["mod+enter Send"], ["escape Close"]],
    ]);
  });
});
