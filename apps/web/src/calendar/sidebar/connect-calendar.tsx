import { Button } from "@avazal/ui/components/buttons/button";
import { EmptyState } from "@avazal/ui/components/feedback/empty-state";
import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { Link } from "@tanstack/react-router";
import { CalendarArt } from "@/components/shell/empty-art";
import { useCalendarGrant } from "@/settings/mailboxes/use-calendar-grant";

const SETTINGS_LINK = buttonVariants({ variant: "brand", size: "mail" });

function SettlingCalendar() {
  return (
    <EmptyState variant="connect">
      <EmptyState.Icon>
        <CalendarArt />
      </EmptyState.Icon>
      <EmptyState.Content>
        <EmptyState.Title>Getting your calendars</EmptyState.Title>
        <EmptyState.Description>
          Google Calendar is connected. Your calendars show here as soon as
          Avazal has read them from Google.
        </EmptyState.Description>
      </EmptyState.Content>
    </EmptyState>
  );
}

export function ConnectCalendar({
  connected,
}: {
  readonly connected: boolean;
}) {
  const { connect } = useCalendarGrant();
  if (connected) {
    return <SettlingCalendar />;
  }
  return (
    <EmptyState variant="connect">
      <EmptyState.Icon>
        <CalendarArt />
      </EmptyState.Icon>
      <EmptyState.Content>
        <EmptyState.Title>Calendar</EmptyState.Title>
        <EmptyState.Description>
          See your week beside your mail. Connect Google Calendar and Avazal
          shows your meetings and checks free times before it suggests them.
        </EmptyState.Description>
      </EmptyState.Content>
      <EmptyState.Actions>
        {connect === undefined ? (
          <Link className={SETTINGS_LINK} to="/settings/mailboxes">
            Connect a mailbox
          </Link>
        ) : (
          <Button onClick={connect} size="mail" variant="brand">
            Connect Google Calendar
          </Button>
        )}
      </EmptyState.Actions>
    </EmptyState>
  );
}
