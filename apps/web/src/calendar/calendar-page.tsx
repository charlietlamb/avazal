import {
  addDays,
  browserTimeZone,
  type LocalDate,
  localDateKey,
} from "@avazal/schema/zoned-time";
import { EmptyState } from "@avazal/ui/components/empty-state";
import { SidebarProvider } from "@avazal/ui/components/ui/sidebar-provider";
import { buttonVariants } from "@avazal/ui/lib/button-variants";
import { cn } from "@avazal/ui/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import type { CSSProperties } from "react";
import { selectCalendars } from "@/calendar/calendar-api";
import { weekDays, weekWindow } from "@/calendar/calendar-layout";
import {
  calendarEventsQuery,
  calendarsQuery,
  refreshCalendarEvents,
} from "@/calendar/calendar-queries";
import { WeekView } from "@/calendar/week-view";
import { MailHomeContext } from "@/components/mail/mail-link";
import { MailSidebar } from "@/components/mail/mail-sidebar";
import { MailUiProvider } from "@/components/mail/mail-ui-provider";
import { SettingsCommands } from "@/components/settings/settings-commands";
import { useSessionUser } from "@/lib/auth-client";
import { inboxQuery } from "@/mail/mail-queries";
import { useMailEvents } from "@/mail/use-mail-events";

const SIDEBAR_STYLE = { "--sidebar-width": "232px" } as CSSProperties;
const INBOX_VIEW = { tab: "needs_reply" } as const;
const NAV = cn(buttonVariants({ variant: "line", size: "sm" }));

const weekTitle = (days: readonly LocalDate[]) => {
  const [first] = days;
  return first === undefined
    ? ""
    : new Intl.DateTimeFormat("en-GB", {
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      }).format(new Date(Date.UTC(first.year, first.month - 1, first.day)));
};

function CalendarList() {
  const queryClient = useQueryClient();
  const calendars = useQuery(calendarsQuery());
  const select = useMutation({
    mutationFn: selectCalendars,
    onSuccess: (next) => {
      queryClient.setQueryData(calendarsQuery().queryKey, next);
      refreshCalendarEvents(queryClient);
    },
  });
  const list = calendars.data ?? [];
  const toggle = (id: string) =>
    select.mutate(
      list
        .filter((calendar) => (calendar.id === id) !== calendar.selected)
        .map((calendar) => calendar.id)
    );
  return (
    <ul aria-label="Calendars" className="flex flex-wrap gap-1.5">
      {list.map((calendar) => (
        <li key={calendar.id}>
          <button
            aria-pressed={calendar.selected}
            className={cn(
              "flex h-6 items-center gap-1.5 rounded-sm border border-border px-2 text-[12px] leading-4",
              calendar.selected
                ? "bg-selected text-ink"
                : "text-ink-faint line-through"
            )}
            onClick={() => toggle(calendar.id)}
            type="button"
          >
            <span
              className="size-1.5 rounded-full bg-ink-faint"
              style={
                calendar.color === null
                  ? undefined
                  : { backgroundColor: calendar.color }
              }
            />
            {calendar.summary}
          </button>
        </li>
      ))}
    </ul>
  );
}

export function CalendarPage({
  start,
  onWeek,
}: {
  readonly start: LocalDate;
  readonly onWeek: (week: string | undefined) => void;
}) {
  useMailEvents();
  const user = useSessionUser();
  const { data: page } = useQuery(inboxQuery(INBOX_VIEW));
  const timeZone = browserTimeZone();
  const days = weekDays(start);
  const calendars = useQuery(calendarsQuery());
  const events = useQuery(calendarEventsQuery(weekWindow(start, timeZone)));
  const [monday = start] = days;
  return (
    <MailHomeContext value="/inbox">
      <MailUiProvider>
        <SidebarProvider
          className="h-svh min-h-0 bg-background text-xs"
          style={SIDEBAR_STYLE}
        >
          <SettingsCommands>
            <MailSidebar calendar page={page ?? null} user={user} view={null} />
            <div className="flex min-w-0 flex-1 flex-col py-2 pr-2 md:peer-data-[state=collapsed]:pl-2">
              <main className="panel-edge flex min-h-0 flex-1 flex-col overflow-clip rounded-panel bg-panel shadow-panel">
                <header className="flex h-12 shrink-0 items-center gap-3 border-border border-b px-4">
                  <h1 className="font-semibold text-[15px] text-ink leading-5">
                    {weekTitle(days)}
                  </h1>
                  <div className="flex gap-1">
                    <button
                      className={NAV}
                      onClick={() => onWeek(localDateKey(addDays(monday, -7)))}
                      type="button"
                    >
                      Previous
                    </button>
                    <button
                      className={NAV}
                      onClick={() => onWeek(undefined)}
                      type="button"
                    >
                      Today
                    </button>
                    <button
                      className={NAV}
                      onClick={() => onWeek(localDateKey(addDays(monday, 7)))}
                      type="button"
                    >
                      Next
                    </button>
                  </div>
                  <div className="ml-auto">
                    <CalendarList />
                  </div>
                </header>
                {calendars.data?.length === 0 ? (
                  <div className="flex flex-1 items-center justify-center p-8">
                    <EmptyState
                      action={
                        <Link className={NAV} to="/settings/mailboxes">
                          Open mailboxes
                        </Link>
                      }
                      description="Grant calendar access to a mailbox to see your week here."
                      title="Google Calendar isn't connected"
                    />
                  </div>
                ) : (
                  <WeekView
                    days={days}
                    events={events.data ?? []}
                    timeZone={timeZone}
                  />
                )}
              </main>
            </div>
          </SettingsCommands>
        </SidebarProvider>
      </MailUiProvider>
    </MailHomeContext>
  );
}
