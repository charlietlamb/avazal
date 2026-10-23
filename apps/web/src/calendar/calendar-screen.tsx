import type { InboxPage } from "@avazal/schema/mail";
import { browserTimeZone } from "@avazal/schema/zoned-time";
import { SidebarProvider } from "@avazal/ui/components/ui/sidebar-provider";
import { useQuery } from "@tanstack/react-query";
import { useLayoutEffect } from "react";
import { CalendarBody } from "@/calendar/calendar-body";
import { CalendarHeader, type CalendarPlace } from "@/calendar/calendar-header";
import { localToday } from "@/calendar/calendar-layout";
import {
  calendarEventsQuery,
  calendarsQuery,
} from "@/calendar/calendar-queries";
import { daysWindow, rangeDays } from "@/calendar/calendar-range";
import { ConnectCalendar } from "@/calendar/connect-calendar";
import { MailHomeContext } from "@/components/mail/mail-link";
import { MailSidebar } from "@/components/mail/mail-sidebar";
import { MailUiProvider } from "@/components/mail/mail-ui-provider";
import type { SidebarUserInfo } from "@/components/mail/sidebar-user";
import { SettingsCommands } from "@/components/settings/settings-commands";
import { AppPanel } from "@/components/shell/app-panel";
import { APP_SIDEBAR_STYLE } from "@/components/shell/app-sidebar-style";
import { AppTabBar } from "@/components/shell/app-tab-bar";
import { HomeTab } from "@/components/shell/home-tab";
import { rememberSection } from "@/mail/use-thread-tabs";

export interface CalendarScreenProps extends CalendarPlace {
  readonly now: Date;
  readonly onPlace: (place: CalendarPlace) => void;
  readonly page: InboxPage | null;
  readonly user: SidebarUserInfo | null;
}

export function CalendarScreen({
  date,
  now,
  onPlace,
  page,
  user,
  view,
}: CalendarScreenProps) {
  const timeZone = browserTimeZone();
  const today = localToday(now, timeZone);
  const days = rangeDays(view, date);
  const window = daysWindow(days, timeZone);
  const calendars = useQuery(calendarsQuery());
  const events = useQuery(calendarEventsQuery(window));
  useLayoutEffect(() => rememberSection("calendar"), []);
  return (
    <MailHomeContext value="/">
      <MailUiProvider>
        <SidebarProvider
          className="h-svh min-h-0 bg-background text-xs"
          style={APP_SIDEBAR_STYLE}
        >
          <SettingsCommands>
            <MailSidebar
              calendar
              now={now}
              page={page}
              user={user}
              view={null}
            />
            <AppPanel
              bar={
                <AppTabBar
                  activeId="calendar"
                  home={<HomeTab active={false} view={null} />}
                />
              }
            >
              <main className="flex min-h-0 min-w-0 flex-1 flex-col">
                <CalendarHeader
                  date={date}
                  onPlace={onPlace}
                  today={today}
                  view={view}
                  window={window}
                />
                {calendars.data?.length === 0 ? (
                  <ConnectCalendar />
                ) : (
                  <CalendarBody
                    date={date}
                    days={days}
                    events={events.data ?? []}
                    now={now}
                    onPlace={onPlace}
                    timeZone={timeZone}
                    today={today}
                    view={view}
                  />
                )}
              </main>
            </AppPanel>
          </SettingsCommands>
        </SidebarProvider>
      </MailUiProvider>
    </MailHomeContext>
  );
}
