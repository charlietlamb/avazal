import { describe, expect, test } from "bun:test";
import { Schema } from "effect";
import { SendOptions } from "../../src/mail/sending/outbox";
import { VerdictRequest } from "../../src/mail/sending/sending-health";

const decodeSend = Schema.decodeUnknownSync(SendOptions);

describe("viewer time zone", () => {
  test("keeps a known zone", () => {
    expect(decodeSend({ timeZone: "Europe/London" }).timeZone).toBe(
      "Europe/London"
    );
  });

  test("drops an unknown zone so the server default applies", () => {
    expect(decodeSend({ timeZone: "Nope/Zone" })).toEqual({});
  });

  test("accepts a request without a zone", () => {
    expect(decodeSend({})).toEqual({});
  });

  test("drops an unknown zone on a compose verdict", () => {
    const request = Schema.decodeUnknownSync(VerdictRequest)({
      _tag: "compose",
      composeId: "mcmp_1",
      timeZone: "Nope/Zone",
    });
    expect("timeZone" in request).toBe(false);
  });

  test("encodes a zone unchanged", () => {
    expect(
      Schema.encodeSync(SendOptions)({ timeZone: "America/New_York" })
    ).toEqual({ timeZone: "America/New_York" });
  });
});
