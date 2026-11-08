import { afterEach, describe, expect, test } from "bun:test";
import { HoldsUnavailable } from "@avazal/schema/calendar/holds";
import { Schema } from "effect";
import { ApiError, apiErrorBody } from "@/lib/network/api";
import { confirmMeeting, placeDraftHolds } from "@/mail/api/holds-api";

const realFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = realFetch;
});

const hold = {
  id: "hold_1",
  start: "2026-11-05T10:00:00.000Z",
  end: "2026-11-05T10:30:00.000Z",
  label: "Intro",
  state: "Held",
  expiresAt: "2026-11-06T10:00:00.000Z",
};

const capture = (reply: unknown) => {
  const bodies: unknown[] = [];
  globalThis.fetch = ((_path: string, init?: RequestInit) => {
    bodies.push(JSON.parse(String(init?.body)));
    return Promise.resolve(Response.json(reply));
  }) as unknown as typeof fetch;
  return bodies;
};

describe("holds api", () => {
  test("posts the same hold and confirm bodies the API decodes", async () => {
    const bodies = capture([hold]);
    await placeDraftHolds("mdrf_1", "3d");
    globalThis.fetch = realFetch;
    const confirmed = capture(hold);
    const placed = await confirmMeeting("mdrf_1", true, ["ada@example.com"]);

    expect(bodies).toEqual([{ draftId: "mdrf_1", expiry: "3d" }]);
    expect(confirmed).toEqual([
      { draftId: "mdrf_1", force: true, attendees: ["ada@example.com"] },
    ]);
    expect(placed.start).toEqual(new Date(hold.start));
  });

  test("reads a conflict from the encoded HoldsUnavailable error", () => {
    const body = Schema.encodeSync(HoldsUnavailable)(
      new HoldsUnavailable({ reason: "Conflict" })
    );
    const unavailable = apiErrorBody(HoldsUnavailable);

    expect(
      unavailable(new ApiError("/v1/scheduling/confirm", 409, body))?.reason
    ).toBe("Conflict");
    expect(
      unavailable(new ApiError("/v1/scheduling/confirm", 409, null))
    ).toBeNull();
  });
});
