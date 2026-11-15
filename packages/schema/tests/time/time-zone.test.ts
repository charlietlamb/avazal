import { describe, expect, test } from "bun:test";
import { Schema } from "effect";
import { ForwardRequest } from "../../src/mail/api/compose";

const decodeForward = Schema.decodeUnknownSync(ForwardRequest);

describe("viewer time zone", () => {
  test("keeps a known zone", () => {
    expect(decodeForward({ timeZone: "Europe/London" }).timeZone).toBe(
      "Europe/London"
    );
  });

  test("drops an unknown zone so the server default applies", () => {
    expect(decodeForward({ timeZone: "Nope/Zone" })).toEqual({});
  });

  test("accepts a request without a zone", () => {
    expect(decodeForward({})).toEqual({});
  });

  test("encodes a zone unchanged", () => {
    expect(
      Schema.encodeSync(ForwardRequest)({ timeZone: "America/New_York" })
    ).toEqual({ timeZone: "America/New_York" });
  });
});
