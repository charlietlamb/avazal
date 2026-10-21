import { describe, expect, test } from "bun:test";
import { DraftId, type Gap } from "@avazal/schema/mail-ai";
import {
  type DraftSegment,
  draftParagraphs,
  draftTagLabel,
  emptyGapIds,
  nextEmptyGap,
  parseDraftBody,
  savedBody,
  sendBlockedReason,
  sendCheck,
  tabTarget,
  writtenBody,
} from "@/mail/draft-body";

const WHEN: Gap = { id: 1, label: "a time", question: "When are you free?" };
const WHO: Gap = { id: 2, label: "customer", question: "Which customer?" };

const BODY = "Are you free {{gap:1}}? Ask {{gap:2}} about it.";

const filled = (
  segments: readonly DraftSegment[],
  values: Readonly<Record<number, string>>
) =>
  segments.map((segment) =>
    segment.kind === "gap"
      ? { ...segment, value: values[segment.gap.id] ?? "" }
      : segment
  );

describe("parseDraftBody", () => {
  test("splits text and gap tokens in order", () => {
    expect(parseDraftBody(BODY, [WHEN, WHO])).toEqual([
      { kind: "text", text: "Are you free " },
      { kind: "gap", gap: WHEN, value: "" },
      { kind: "text", text: "? Ask " },
      { kind: "gap", gap: WHO, value: "" },
      { kind: "text", text: " about it." },
    ]);
  });

  test("keeps a token with no matching gap as plain text", () => {
    expect(parseDraftBody("See {{gap:9}} soon", [WHEN])).toEqual([
      { kind: "text", text: "See {{gap:9}} soon" },
    ]);
  });

  test("drops empty text around a gap at the edges", () => {
    expect(parseDraftBody("{{gap:1}}", [WHEN])).toEqual([
      { kind: "gap", gap: WHEN, value: "" },
    ]);
  });
});

describe("filling gaps", () => {
  const segments = parseDraftBody(BODY, [WHEN, WHO]);

  test("writes the body with every gap value substituted", () => {
    expect(
      writtenBody(filled(segments, { 1: "Thursday at 2", 2: "Harbor" }))
    ).toBe("Are you free Thursday at 2? Ask Harbor about it.");
  });

  test("saves filled gaps as text and keeps empty gaps as tokens", () => {
    expect(savedBody(filled(segments, { 1: "Thursday at 2" }))).toBe(
      "Are you free Thursday at 2? Ask {{gap:2}} about it."
    );
  });

  test("treats whitespace as empty", () => {
    expect(emptyGapIds(filled(segments, { 1: "  ", 2: "Harbor" }))).toEqual([
      1,
    ]);
  });
});

describe("sendCheck", () => {
  const segments = parseDraftBody(BODY, [WHEN, WHO]);
  const open = { draftId: DraftId.make("mdrf_open"), stale: false };

  test("blocks on the first empty gap", () => {
    expect(sendCheck(filled(segments, { 2: "Harbor" }), open)).toEqual({
      kind: "blocked",
      gapId: 1,
    });
  });

  test("sends the final body and the gap values once every gap is filled", () => {
    expect(
      sendCheck(filled(segments, { 1: "Thursday at 2", 2: "Harbor" }), open)
    ).toEqual({
      kind: "ready",
      reply: {
        draftId: DraftId.make("mdrf_open"),
        body: "Are you free Thursday at 2? Ask Harbor about it.",
        gapValues: { "1": "Thursday at 2", "2": "Harbor" },
      },
    });
  });

  test("refuses an empty body", () => {
    expect(sendCheck([{ kind: "text", text: "  \n" }], open)).toEqual({
      kind: "empty",
    });
  });

  test("refuses a stale draft even when every gap is filled", () => {
    expect(
      sendCheck(filled(segments, { 1: "Thursday", 2: "Harbor" }), {
        ...open,
        stale: true,
      })
    ).toEqual({ kind: "stale" });
  });

  test("explains how many gaps are left", () => {
    expect(sendBlockedReason(segments)).toBe("Fill 2 gaps to send");
    expect(sendBlockedReason(filled(segments, { 1: "Thursday" }))).toBe(
      "Fill 1 gap to send"
    );
    expect(
      sendBlockedReason(filled(segments, { 1: "Thursday", 2: "Harbor" }))
    ).toBe(null);
  });
});

describe("moving between gaps", () => {
  const three: Gap = { id: 3, label: "price", question: "What price?" };
  const segments = parseDraftBody("{{gap:1}} {{gap:2}} {{gap:3}}", [
    WHEN,
    WHO,
    three,
  ]);

  test("Tab from the text goes to the first empty gap after the caret", () => {
    expect(tabTarget(filled(segments, { 1: "Monday" }), null, [1, 2, 3])).toBe(
      2
    );
    expect(tabTarget(segments, null, [3])).toBe(3);
  });

  test("Tab from the text wraps to the first empty gap", () => {
    expect(tabTarget(filled(segments, { 1: "Monday" }), null, [])).toBe(2);
  });

  test("Tab from a gap skips filled gaps and wraps", () => {
    expect(tabTarget(filled(segments, { 2: "Harbor" }), 1, [])).toBe(3);
    expect(tabTarget(segments, 3, [])).toBe(1);
  });

  test("Tab finds nothing once every gap is filled", () => {
    const done = filled(segments, { 1: "a", 2: "b", 3: "c" });
    expect(tabTarget(done, 3, [])).toBe(null);
    expect(tabTarget(done, null, [1])).toBe(null);
  });

  test("finds the next empty gap after the current one", () => {
    const partial = filled(segments, { 2: "Harbor" });
    expect(nextEmptyGap(partial, 1)).toBe(3);
    expect(nextEmptyGap(partial, 3)).toBe(1);
    expect(nextEmptyGap(filled(segments, { 1: "a", 2: "b", 3: "c" }), 1)).toBe(
      null
    );
  });
});

test("labels the inbox row by unfilled gaps", () => {
  expect(draftTagLabel(0)).toEqual({ tag: "Draft", gaps: null });
  expect(draftTagLabel(1)).toEqual({ tag: "Draft", gaps: "1 gap" });
  expect(draftTagLabel(3)).toEqual({ tag: "Draft", gaps: "3 gaps" });
});

describe("draftParagraphs", () => {
  test("splits text on blank lines and keeps gaps in their paragraph", () => {
    const paragraphs = draftParagraphs(
      parseDraftBody("Hi,\n\nFee is {{gap:1}} a month.\n\nBest,\nCharlie", [
        WHEN,
      ])
    );
    expect(
      paragraphs.map((paragraph) =>
        paragraph.map((segment) =>
          segment.kind === "gap" ? `[${segment.gap.id}]` : segment.text
        )
      )
    ).toEqual([["Hi,"], ["Fee is ", "[1]", " a month."], ["Best,\nCharlie"]]);
  });
});
