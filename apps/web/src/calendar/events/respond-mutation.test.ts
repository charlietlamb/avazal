import { describe, expect, test } from "bun:test";
import type { CalendarEventDetail } from "@avazal/schema/calendar/api";
import { CalendarEventWireId, CalendarId } from "@avazal/schema/calendar/api";
import { CalendarDate } from "@avazal/schema/calendar/calendar";
import {
  MutationObserver,
  QueryClient,
  QueryObserver,
} from "@tanstack/react-query";
import { eventDetailQuery } from "@/calendar/calendar-queries";
import { respondMutation } from "@/calendar/events/respond-mutation";

const DETAIL: CalendarEventDetail = {
  id: CalendarEventWireId.make("event"),
  calendarId: CalendarId.make("cal"),
  title: "Standup",
  time: {
    _tag: "AllDay",
    startDate: CalendarDate.make("2026-11-04"),
    endDate: CalendarDate.make("2026-11-05"),
  },
  kind: "default",
  availability: "busy",
  status: "confirmed",
  meetingLink: null,
  calendar: { summary: "Work", color: null },
  organizer: "boss@example.com",
  attendees: [
    {
      email: "me@example.com",
      name: null,
      responseStatus: "needsAction",
      self: true,
      organizer: false,
    },
  ],
  description: null,
  recurring: false,
  thread: null,
};

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

const myResponse = (client: QueryClient) =>
  client.getQueryData(eventDetailQuery(DETAIL.id).queryKey)?.attendees[0]
    ?.responseStatus;

describe("respondMutation", () => {
  test("a detail fetch in flight does not undo the RSVP", async () => {
    const client = new QueryClient();
    let land: (detail: CalendarEventDetail) => void = () => undefined;
    const observer = new QueryObserver(client, {
      queryKey: eventDetailQuery(DETAIL.id).queryKey,
      queryFn: () =>
        new Promise<CalendarEventDetail>((resolve) => {
          land = resolve;
        }),
    });
    const unsubscribe = observer.subscribe(() => undefined);
    client.setQueryData(eventDetailQuery(DETAIL.id).queryKey, DETAIL);
    new MutationObserver(
      client,
      respondMutation(client, DETAIL.id, () => Promise.resolve())
    )
      .mutate("accepted")
      .catch(() => undefined);
    await settle();
    land(DETAIL);
    await settle();
    expect(myResponse(client)).toBe("accepted");
    unsubscribe();
  });

  test("a failed RSVP restores the previous answer", async () => {
    const client = new QueryClient();
    client.setQueryData(eventDetailQuery(DETAIL.id).queryKey, DETAIL);
    await new MutationObserver(
      client,
      respondMutation(client, DETAIL.id, () =>
        Promise.reject(new Error("offline"))
      )
    )
      .mutate("declined")
      .catch(() => undefined);
    expect(myResponse(client)).toBe("needsAction");
  });
});
