import { afterEach, describe, expect, test } from "bun:test";
import { MeetingUnavailable } from "@avazal/schema/calendar/invites";
import { Schema } from "effect";
import { ApiError, apiErrorBody } from "@/lib/network/api";
import { confirmMeeting, fetchDraftMeeting } from "@/mail/api/meetings-api";

const realFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = realFetch;
});

const meeting = {
  start: "2026-11-05T10:00:00.000Z",
  end: "2026-11-05T10:30:00.000Z",
};

const capture = (reply: unknown) => {
  const calls: { path: string; body: unknown }[] = [];
  globalThis.fetch = ((path: string, init?: RequestInit) => {
    calls.push({
      path,
      body: init?.body ? JSON.parse(String(init.body)) : undefined,
    });
    return Promise.resolve(Response.json(reply));
  }) as unknown as typeof fetch;
  return calls;
};

describe("meetings api", () => {
  test("posts the confirm body the API decodes", async () => {
    const calls = capture(meeting);
    const booked = await confirmMeeting("mdrf_1", true, ["ada@example.com"]);

    expect(calls.map(({ body }) => body)).toEqual([
      { draftId: "mdrf_1", force: true, attendees: ["ada@example.com"] },
    ]);
    expect(booked.start).toEqual(new Date(meeting.start));
  });

  test("decodes a confirm reply that carries extra fields", async () => {
    capture({ ...meeting, id: "hold_1", label: "Intro", state: "Confirmed" });
    expect(await confirmMeeting("mdrf_1", false, ["ada@example.com"])).toEqual({
      start: new Date(meeting.start),
      end: new Date(meeting.end),
    });
  });

  test("reads a draft without a booked meeting as null", async () => {
    const calls = capture(null);

    expect(await fetchDraftMeeting("mdrf_1")).toBeNull();
    expect(calls[0]?.path).toEndWith("/v1/scheduling/meeting?draftId=mdrf_1");
  });

  test("reads a conflict from the encoded MeetingUnavailable error", () => {
    const body = Schema.encodeSync(MeetingUnavailable)(
      new MeetingUnavailable({ reason: "Conflict" })
    );
    const unavailable = apiErrorBody(MeetingUnavailable);

    expect(
      unavailable(new ApiError("/v1/scheduling/confirm", 409, body))?.reason
    ).toBe("Conflict");
    expect(
      unavailable(new ApiError("/v1/scheduling/confirm", 409, null))
    ).toBeNull();
  });
});
