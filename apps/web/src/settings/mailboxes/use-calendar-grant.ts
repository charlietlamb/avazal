import { useQuery } from "@tanstack/react-query";
import { startPermissionUpdate } from "@/errors/show-error-toast";
import { mailboxesQuery } from "@/settings/api/settings-queries";

export function useCalendarGrant() {
  const mailboxes = useQuery(mailboxesQuery).data;
  const first = mailboxes?.[0];
  return {
    connected: mailboxes?.some(
      (mailbox) => mailbox.grants.calendar === "granted"
    ),
    connect:
      first === undefined
        ? undefined
        : () => startPermissionUpdate("calendar", first.id),
  };
}
