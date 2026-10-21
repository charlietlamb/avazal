import { Button } from "@avazal/ui/components/button";
import { StatusPill } from "@avazal/ui/components/status-pill";
import { CalendarBlankIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { SettingsRow } from "@/components/settings/settings-row";
import { startPermissionUpdate } from "@/errors/show-error-toast";
import { mailboxesQuery } from "@/settings/settings-queries";

export function CalendarRow() {
  const mailboxes = useQuery(mailboxesQuery).data;
  const connected = mailboxes?.some(
    (mailbox) => mailbox.grants.calendar === "granted"
  );
  const first = mailboxes?.[0];
  return (
    <SettingsRow
      action={
        connected ? (
          <StatusPill tone="ok">Connected</StatusPill>
        ) : (
          <Button
            disabled={first === undefined}
            onClick={() => startPermissionUpdate("calendar", first?.id)}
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
