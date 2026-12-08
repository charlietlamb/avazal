import { expect, test } from "bun:test";
import { CalendarId, CalendarView } from "@avazal/schema/calendar/api";
import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { calendarsQuery } from "@/calendar/calendar-queries";
import { toggleCalendar } from "@/calendar/events/use-calendar-selection";

const calendar = (id: string, selected: boolean): CalendarView => ({
  id: CalendarId.make(id),
  accountId: CalendarView.fields.accountId.make("account"),
  googleId: id,
  summary: id,
  color: null,
  primary: false,
  selected,
  timeZone: "UTC",
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

test("a calendars fetch in flight does not undo a toggle", async () => {
  const client = new QueryClient();
  const { queryKey } = calendarsQuery();
  const before = [calendar("work", true), calendar("home", false)];
  client.setQueryData(queryKey, before);
  let land: (calendars: readonly CalendarView[]) => void = () => undefined;
  const observer = new QueryObserver(client, {
    queryKey,
    queryFn: () =>
      new Promise<readonly CalendarView[]>((resolve) => {
        land = resolve;
      }),
    staleTime: 0,
  });
  const unsubscribe = observer.subscribe(() => undefined);
  await settle();
  expect(toggleCalendar(client, "home")).toEqual([
    CalendarId.make("work"),
    CalendarId.make("home"),
  ]);
  land(before);
  await settle();
  expect(
    client.getQueryData(queryKey)?.map(({ selected }) => selected)
  ).toEqual([true, true]);
  unsubscribe();
});
