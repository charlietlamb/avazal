import { describe, expect, test } from "bun:test";
import { Either, Schema } from "effect";
import {
  type InboxTuning,
  type Rating,
  shows,
} from "../../src/inbox/sensitivity";
import { InboxSettingsInput, NOTE_MAX } from "../../src/schema/inbox-settings";

const SLACK = "slack.message.posted";
const REVIEW = "github.pull_request.review_requested";
const MAIL = "gmail.message.received";

const at = (sensitivity: InboxTuning["sensitivity"], picks = {}) => ({
  sensitivity,
  picks,
});

const routine: Rating = { important: 0.3, aboutCode: 0.1 };
const urgent: Rating = { important: 0.9, aboutCode: 0.1 };
const chatter: Rating = { important: 0.05, aboutCode: 0.1 };

describe("inbox sensitivity", () => {
  test("quiet shows only what clearly needs you", () => {
    expect(shows(at("quiet"), SLACK, urgent)).toBe(true);
    expect(shows(at("quiet"), SLACK, routine)).toBe(false);
  });

  test("balanced adds routine asks, all adds chatter", () => {
    expect(shows(at("balanced"), SLACK, routine)).toBe(true);
    expect(shows(at("balanced"), SLACK, chatter)).toBe(false);
    expect(shows(at("all"), SLACK, chatter)).toBe(true);
  });

  test("an unrated ask is shown, so a judge outage never hides work", () => {
    expect(shows(at("quiet"), SLACK, {})).toBe(true);
  });

  test("a skipped kind hides even urgent asks, by source or by topic", () => {
    const noCode = at("all", { code: "skip" });
    expect(shows(noCode, REVIEW, urgent)).toBe(false);
    expect(shows(noCode, SLACK, { ...urgent, aboutCode: 0.9 })).toBe(false);
    expect(shows(noCode, SLACK, urgent)).toBe(true);
  });

  test("a flagged kind is shown one stop louder, never past balanced", () => {
    const flagged = at("quiet", { email: "flag" });
    expect(shows(flagged, MAIL, routine)).toBe(true);
    expect(shows(flagged, SLACK, routine)).toBe(false);
    expect(shows(flagged, MAIL, chatter)).toBe(false);
  });

  test("skip wins over flag", () => {
    const both = at("all", { slack: "flag", code: "skip" });
    expect(shows(both, SLACK, { ...urgent, aboutCode: 0.9 })).toBe(false);
  });
});

describe("inbox settings input", () => {
  const decode = Schema.decodeUnknownEither(InboxSettingsInput);

  test("the note is trimmed and bounded", () => {
    expect(decode({ sensitivity: "quiet", note: "  skip code  " })).toEqual(
      Either.right({ sensitivity: "quiet", note: "skip code" })
    );
    expect(
      Either.isLeft(
        decode({ sensitivity: "quiet", note: "x".repeat(NOTE_MAX + 1) })
      )
    ).toBe(true);
  });

  test("only the three stops are accepted", () => {
    expect(Either.isLeft(decode({ sensitivity: "loud", note: "" }))).toBe(true);
  });
});
