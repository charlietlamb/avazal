import { describe, expect, test } from "bun:test";
import { feedbackExpectation } from "../../evals/ambient-feedback";

const row = (kind: string, value: string | null = null) => ({
  conversationId: "chcv_a",
  messageId: "1.0",
  kind,
  value,
});

describe("feedback into the ambient suite", () => {
  test("the latest valid correction sets the type and not_ask clears the ask", () => {
    expect(
      feedbackExpectation([
        row("corrected", "bug"),
        row("not_ask"),
        row("corrected", "request"),
        row("corrected", "not-a-type"),
      ])
    ).toEqual({ type: "request", asksAction: false });
  });

  test("a message with no usable marks expects nothing", () => {
    expect(feedbackExpectation([row("corrected", null)])).toEqual({});
  });
});
