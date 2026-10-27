import { Button } from "@avazal/ui/components/button";
import { List } from "@avazal/ui/components/list";
import { StatusPill } from "@avazal/ui/components/status-pill";
import { SettingsLane } from "@/components/settings/settings-lane";
import { useCalendarGrant } from "@/settings/use-calendar-grant";

export function CalendarRow() {
  const { connected, connect } = useCalendarGrant();
  return (
    <List.Row>
      <List.Content>
        <List.Title>Google Calendar</List.Title>
        <List.Description>
          {connected
            ? "Time zone and busy times follow your calendar."
            : "Follow its time zone and busy times."}
        </List.Description>
      </List.Content>
      <SettingsLane kind="action">
        {connected ? (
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
        )}
      </SettingsLane>
    </List.Row>
  );
}
