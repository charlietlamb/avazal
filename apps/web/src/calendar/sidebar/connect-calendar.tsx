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
      </EmptyState.Content>
      <EmptyState.Actions>
        {connect === undefined ? (
          <Link className={SETTINGS_LINK} to="/w/settings/mailboxes">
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
