import { describe, expect, test } from "bun:test";
import { draftSummary } from "./draft-summary";
import { Draft, DraftId } from "./mail-ai";

describe("draftSummary preview", () => {
  test("previews the first line after the greeting, with gaps shown as an ellipsis", () => {
    const summary = draftSummary(
      DraftId.make("mdrf_preview"),
      {
        _tag: "Ready",
        draft: new Draft({
          body: "Hi Daniel,\n\nThe retention fee would be {{gap:1}} per month.",
          gaps: [{ id: 1, label: "amount", question: "What fee?" }],
        }),
      },
      null
    );
    expect([summary?.gaps, summary?.preview]).toEqual([
      1,
      "The retention fee would be … per month.",
    ]);
  });
});
