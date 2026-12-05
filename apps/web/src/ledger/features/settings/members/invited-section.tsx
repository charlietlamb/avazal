import { useSuspenseQuery } from "@tanstack/react-query";
import { useAccount } from "@/ledger/api/account-context";
import { Settings } from "@/ledger/features/settings/layout/settings";
import { InviteRow } from "@/ledger/features/settings/members/invite-row";
import { invitesOptions } from "@/ledger/queries/settings-queries";

export function InvitedSection({ needle }: { readonly needle: string }) {
  const { data: invites } = useSuspenseQuery(invitesOptions(useAccount()));
  const visible = invites.filter((invite) =>
    invite.email.toLowerCase().includes(needle)
  );

  return (
    visible.length > 0 && (
      <Settings.Section title="Invited">
        {visible.map((invite) => (
          <InviteRow invite={invite} key={invite.id} />
        ))}
      </Settings.Section>
    )
  );
}
