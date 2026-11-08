import { Badge } from "@avazal/ui/components/badge/badge";
import { Button } from "@avazal/ui/components/buttons/button";
import { List } from "@avazal/ui/components/list/list";
import { SettingsLane } from "@/components/settings/layout/settings-lane";
import { useCalendarGrant } from "@/settings/mailboxes/use-calendar-grant";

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
          <Badge variant="status">
            <Badge.Dot tone="ok" />
            Connected
          </Badge>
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
