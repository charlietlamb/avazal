import type { ConnectInvitation } from "@avazal/schema/chat/connections/connect-invitation";
import type { ExternalId } from "@avazal/schema/chat/ids";
import { List } from "@avazal/ui/components/list/list";
import { ConnectInvitationRow } from "@/components/chat/channels/connect/connect-invitation-row";

const GROUPS = [
  { direction: "incoming", label: "Received" },
  { direction: "outgoing", label: "Sent" },
] as const;

export function ConnectInvitationList({
  invitations,
  onOpen,
}: {
  readonly invitations: readonly ConnectInvitation[];
  readonly onOpen: (id: ExternalId) => void;
}) {
  const now = new Date();
  if (invitations.length === 0) {
    return (
      <p className="text-ink-subtle text-label">
        No Slack Connect invitations yet
      </p>
    );
  }
  return (
    <section aria-label="Invitations" className="flex flex-col gap-3">
      {GROUPS.map(({ direction, label }) => {
        const rows = invitations.filter(
          (invitation) => invitation.direction === direction
        );
        return rows.length === 0 ? null : (
          <div className="flex flex-col gap-1.5" key={direction}>
            <h3 className="font-medium text-ink-subtle text-xs">{label}</h3>
            <List aria-label={`${label} invitations`} density="card">
              {rows.map((invitation) => (
                <ConnectInvitationRow
                  invitation={invitation}
                  key={invitation.id}
                  now={now}
                  onOpen={() => onOpen(invitation.id)}
                />
              ))}
            </List>
          </div>
        );
      })}
    </section>
  );
}
