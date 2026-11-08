import { describe, expect, test } from "bun:test";
import { Duration, Option } from "effect";
import { parseRetryAfter } from "../../src/providers/retry";

const NOW = Date.parse("2026-11-05T12:00:00Z");

const millis = (header: string | undefined) =>
  Option.map(parseRetryAfter(header, NOW), Duration.toMillis);

describe("parseRetryAfter", () => {
  test("reads delay-seconds", () => {
    expect(millis("30")).toEqual(Option.some(30_000));
    expect(millis("0")).toEqual(Option.some(0));
  });

  test("reads an HTTP date relative to now", () => {
    expect(millis("Thu, 05 Nov 2026 12:00:10 GMT")).toEqual(
      Option.some(10_000)
    );
    expect(millis("Thu, 05 Nov 2026 11:59:00 GMT")).toEqual(Option.some(0));
  });

  test("ignores missing, empty, negative and unreadable values", () => {
    expect(millis(undefined)).toEqual(Option.none());
    expect(millis("")).toEqual(Option.none());
    expect(millis("-5")).toEqual(Option.none());
    expect(millis("soon")).toEqual(Option.none());
  });
});
