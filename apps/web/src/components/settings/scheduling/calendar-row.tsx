import { Button } from "@avazal/ui/components/button";
import { StatusPill } from "@avazal/ui/components/status-pill";
import { SettingsRow } from "@/components/settings/settings-row";
import { useCalendarGrant } from "@/settings/use-calendar-grant";

export function CalendarRow() {
  const { connected, connect } = useCalendarGrant();
  return (
    <SettingsRow
      action={
        connected ? (
          <StatusPill tone="ok">Connected</StatusPill>
        ) : (
          <Button
            aria-label="Connect Google Calendar"
            className="text-xs"
            disabled={connect === undefined}
            onClick={connect}
            size="mail"
            type="button"
            variant="line"
          >
            Connect
          </Button>
        )
      }
      description={
        connected
          ? "Time zone and busy times follow your calendar."
          : "Follow its time zone and busy times."
      }
      title="Google Calendar"
    />
  );
}
