import { Button } from "@avazal/ui/components/button";
import { buttonVariants } from "@avazal/ui/lib/button-variants";
import { Link } from "@tanstack/react-router";
import { ConnectState } from "@/components/shell/connect-state";
import { CalendarArt } from "@/components/shell/empty-art";
import { useCalendarGrant } from "@/settings/use-calendar-grant";

const SETTINGS_LINK = buttonVariants({ variant: "brand", size: "mail" });

export function ConnectCalendar() {
  const { connect } = useCalendarGrant();
  return (
    <ConnectState
      action={
        connect === undefined ? (
          <Link className={SETTINGS_LINK} to="/settings/mailboxes">
            Connect a mailbox
          </Link>
        ) : (
          <Button onClick={connect} size="mail" variant="brand">
            Connect Google Calendar
          </Button>
        )
      }
      art={<CalendarArt />}
      description="See your week beside your mail. Connect Google Calendar and Avazal shows your meetings and checks free times before it suggests them."
      title="Calendar"
    />
  );
}
