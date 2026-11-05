import type { InboxPage } from "@avazal/schema/mail";
import { SidePane } from "@avazal/ui/components/side-pane";
import { Sidebar } from "@avazal/ui/components/ui/sidebar";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarBody } from "@/calendar/calendar-body";
import { CalendarHeader } from "@/calendar/calendar-header";
import { localToday } from "@/calendar/calendar-layout";
import { calendarMenuItems } from "@/calendar/calendar-menu-items";
import {
  calendarEventsQuery,
  calendarsQuery,
  coveringEvents,
  eventDetailQuery,
} from "@/calendar/calendar-queries";
import {
  type CalendarPlace,
  daysWindow,
  rangeDays,
} from "@/calendar/calendar-range";
import { CalendarSidebarPanel } from "@/calendar/calendar-sidebar";
import { ConnectCalendar } from "@/calendar/connect-calendar";
import { EventColorsContext, eventColors } from "@/calendar/event-colors";
import { EventPane } from "@/calendar/event-pane";
import { EventSelectionContext } from "@/calendar/event-selection";
import { workingStart } from "@/calendar/opening-scroll";
import { settlingPollMs } from "@/calendar/settling-poll";
import { CONNECTABLE } from "@/chat/provider-display";
import { MailAccountMenu } from "@/components/mail/mail-account-menu";
import { MailHomeContext } from "@/components/mail/mail-link";
import { MailTabBar } from "@/components/mail/mail-tab-bar";
import { MailUiProvider } from "@/components/mail/mail-ui-provider";
import { SettingsCommands } from "@/components/settings/settings-commands";
import type { SidebarUserInfo } from "@/components/shell/account-menu-items";
import { AppPanel } from "@/components/shell/app-panel";
import { AppRail } from "@/components/shell/app-rail";
import { AppSidebarProvider } from "@/components/shell/app-sidebar-provider";
import { APP_SIDEBAR_STYLE } from "@/components/shell/app-sidebar-style";
import { RailPlusButton } from "@/components/shell/rail-plus-button";
import { SidebarBrandControls } from "@/components/shell/sidebar-brand-controls";
import { startAddAccount } from "@/errors/show-error-toast";
import { browserTimeZone } from "@/lib/browser-time-zone";
import { useDesktopAttention } from "@/lib/use-desktop-attention";
import { inboxUnread } from "@/mail/inbox-unread";
import { schedulingPreferencesQuery } from "@/settings/settings-queries";
import { useCalendarGrant } from "@/settings/use-calendar-grant";
import { sectionTab } from "@/tabs/tab-model";
import { useChatRailUnread } from "@/tabs/use-chat-rail-unread";
import { useEnsureTab } from "@/tabs/use-ensure-tab";

const CALENDAR_TAB = sectionTab("calendar");

const NEW_EVENT_URL = "https://calendar.google.com/calendar/r/eventedit";

const openNewEvent = () => {
  window.open(NEW_EVENT_URL, "_blank", "noopener,noreferrer");
};

interface CalendarScreenProps extends CalendarPlace {
  readonly eventId: string | null;
  readonly now: Date;
  readonly onPlace: (place: CalendarPlace) => void;
  readonly onSelectEvent: (eventId: string | null) => void;
  readonly page: InboxPage | null;
  readonly user: SidebarUserInfo | null;
}

export function CalendarScreen({
  date,
  eventId,
  now,
  onPlace,
  onSelectEvent,
  page,
  user,
  view,
}: CalendarScreenProps) {
  const timeZone = browserTimeZone();
  const today = localToday(now, timeZone);
  const days = rangeDays(view, date);
  const range = daysWindow(days, timeZone);
  const { connected } = useCalendarGrant();
  const calendars = useQuery({
    ...calendarsQuery(),
    refetchInterval: (query) =>
      connected === true && query.state.data?.length === 0
        ? settlingPollMs(query.state.dataUpdateCount)
        : false,
  });
  const preferences = useQuery(schedulingPreferencesQuery);
  const queryClient = useQueryClient();
  const events = useQuery({
    ...calendarEventsQuery(range),
    placeholderData: (previous) =>
      coveringEvents(queryClient, range) ?? previous,
  });
  const chatUnread = useChatRailUnread();
  useEnsureTab(CALENDAR_TAB);
  useDesktopAttention(page?.counts.needs_reply);
  return (
    <MailHomeContext value="/">
      <MailUiProvider>
        <AppSidebarProvider
          className="h-svh min-h-0 bg-background text-xs"
          style={APP_SIDEBAR_STYLE}
        >
          <SettingsCommands
            commands={calendarMenuItems({
              date,
              onNewEvent: openNewEvent,
              onPlace,
              today,
              view,
            })}
          >
            <Sidebar className="p-0" collapsible="offcanvas" variant="inset">
              <div className="flex h-full">
                <AppRail
                  account={<MailAccountMenu user={user} />}
                  active="calendar"
                  now={now}
                  plus={
                    <RailPlusButton
                      label="Add account"
                      onClick={startAddAccount}
                    />
                  }
                  provider={CONNECTABLE}
                  unread={{ chat: chatUnread, mail: inboxUnread(page) }}
                />
                <CalendarSidebarPanel
                  date={date}
                  header={<SidebarBrandControls user={user} />}
                  onNewEvent={openNewEvent}
                  onPlace={onPlace}
                  today={today}
                  view={view}
                />
              </div>
            </Sidebar>
            <AppPanel
              bar={<MailTabBar activeId="calendar" section="calendar" />}
            >
              <SidePane.Layout
                pane={
                  eventId === null ? null : (
                    <EventPane
                      eventId={eventId}
                      now={now}
                      onClose={() => onSelectEvent(null)}
                      timeZone={timeZone}
                    />
                  )
                }
              >
                <EventSelectionContext
                  value={{
                    selected: eventId,
                    select: onSelectEvent,
                    warm: (id) => {
                      queryClient
                        .prefetchQuery(eventDetailQuery(id))
                        .catch(() => undefined);
                    },
                  }}
                >
                  <main className="flex min-h-0 min-w-0 flex-1 flex-col">
                    <CalendarHeader
                      date={date}
                      onPlace={onPlace}
                      today={today}
                      view={view}
                    />
                    {calendars.data?.length === 0 ? (
                      <ConnectCalendar connected={connected === true} />
                    ) : (
                      <EventColorsContext
                        value={eventColors(calendars.data ?? [])}
                      >
                        <CalendarBody
                          date={date}
                          days={days}
                          events={events.data ?? []}
                          now={now}
                          onPlace={onPlace}
                          timeZone={timeZone}
                          today={today}
                          view={view}
                          workStart={workingStart(
                            preferences.data?.workingHours ?? []
                          )}
                        />
                      </EventColorsContext>
                    )}
                  </main>
                </EventSelectionContext>
              </SidePane.Layout>
            </AppPanel>
          </SettingsCommands>
        </AppSidebarProvider>
      </MailUiProvider>
    </MailHomeContext>
  );
}
