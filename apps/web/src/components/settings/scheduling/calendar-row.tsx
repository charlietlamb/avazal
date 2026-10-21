import { Button } from "@avazal/ui/components/button";
import { StatusPill } from "@avazal/ui/components/status-pill";
import { CalendarBlankIcon } from "@phosphor-icons/react";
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
            disabled={connect === undefined}
            onClick={connect}
            size="mail"
            type="button"
            variant="line"
          >
            <CalendarBlankIcon />
            Connect Calendar
          </Button>
        )
      }
      description={
        connected
          ? "Your time zone follows your primary Google calendar."
          : "Connect Google Calendar so Avazal can follow your calendar's time zone and free time. Until then it uses this browser's time zone."
      }
      title="Calendar"
    />
  );
}
