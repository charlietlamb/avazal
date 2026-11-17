import type { InboxPage } from "@avazal/schema/mail/api/inbox";
import { SidePane } from "@avazal/ui/components/side-pane/side-pane";
import { Sidebar } from "@avazal/ui/components/ui/sidebar/sidebar";
import { useMetaKeyLabel } from "@avazal/ui/hooks/keyboard/use-meta-key-label";
import { useQuery, useQueryClient } from "@tanstack/react-query";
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
import {
  EventColorsContext,
  eventColors,
} from "@/calendar/events/event-colors";
import { EventPane } from "@/calendar/events/event-pane";
import { EventSelectionContext } from "@/calendar/events/event-selection";
import { workingStart } from "@/calendar/grid/opening-scroll";
import { CalendarBody } from "@/calendar/layout/calendar-body";
import { CalendarHeader } from "@/calendar/layout/calendar-header";
import { localToday } from "@/calendar/layout/calendar-layout";
import { calendarMenuItems } from "@/calendar/layout/calendar-menu-items";
import { settlingPollMs } from "@/calendar/settling-poll";
import { CalendarSidebarPanel } from "@/calendar/sidebar/calendar-sidebar";
import { ConnectCalendar } from "@/calendar/sidebar/connect-calendar";
import { CONNECTABLE } from "@/chat/connect/provider-display";
import { MailHomeContext } from "@/components/mail/shell/mail-link";
import { MailTabBar } from "@/components/mail/shell/mail-tab-bar";
import { MailUiProvider } from "@/components/mail/shell/mail-ui-provider";
import { MailAccountMenu } from "@/components/mail/sidebar/mail-account-menu";
import { SettingsCommands } from "@/components/settings/layout/settings-commands";
import type { SidebarUserInfo } from "@/components/shell/account/account-menu-items";
import { AppPanel } from "@/components/shell/app-panel";
import { AppSidebarProvider } from "@/components/shell/app-sidebar-provider";
import { APP_SIDEBAR_STYLE } from "@/components/shell/app-sidebar-style";
import { AppRail } from "@/components/shell/rail/app-rail";
import { RailPlusButton } from "@/components/shell/rail/rail-plus-button";
import { railCount } from "@/components/shell/rail/rail-spaces";
import { SidebarBrandControls } from "@/components/shell/sidebar-brand-controls";
import { startAddAccount } from "@/errors/show-error-toast";
import { browserTimeZone } from "@/lib/browser-time-zone";
import { useDesktopAttention } from "@/lib/desktop/use-desktop-attention";
import { inboxNeedsReply } from "@/mail/inbox/inbox-needs-reply";
import { schedulingPreferencesQuery } from "@/settings/api/settings-queries";
import { useCalendarGrant } from "@/settings/mailboxes/use-calendar-grant";
import { useEnsureTab } from "@/tabs/navigation/use-ensure-tab";
import { sectionTab } from "@/tabs/store/tab-schema";
import { useChatRailUnread } from "@/tabs/unread/use-chat-rail-unread";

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
  const mod = useMetaKeyLabel();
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
              mod,
              onNewEvent: openNewEvent,
              onPlace,
              today,
              view,
            })}
          >
            <Sidebar>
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
                  unread={{
                    chat: chatUnread,
                    mail: railCount(inboxNeedsReply(page)),
                  }}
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
