import { createFileRoute, Outlet } from "@tanstack/react-router";
import { MailShell } from "@/components/mail/mail-shell";
import { composeListQuery, countsQuery } from "@/mail/mail-queries";

export const Route = createFileRoute("/_authed/mail")({
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(countsQuery),
      context.queryClient.ensureQueryData(composeListQuery),
    ]),
  component: MailLayout,
});

function MailLayout() {
  return (
    <MailShell>
      <Outlet />
    </MailShell>
  );
}
