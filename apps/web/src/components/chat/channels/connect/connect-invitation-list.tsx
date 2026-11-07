import type {
  ConnectCommand,
  ConnectInvite,
} from "@avazal/schema/chat/connections/connect";
import { Button } from "@avazal/ui/components/buttons/button";

const invitationStatus = (invite: ConnectInvite) => {
  if (invite.pendingTeams.length > 0) {
    return "Awaiting approval";
  }
  if (invite.canAccept) {
    return "Invitation received";
  }
  if (invite.direction === "outgoing" && invite.status === "sent") {
    return "Invitation sent";
  }
  return "Awaiting confirmation from Slack";
};

export function ConnectInvitationList({
  invites,
  canInvite,
  onReview,
}: {
  readonly invites: readonly ConnectInvite[];
  readonly canInvite: boolean;
  readonly onReview: (command: ConnectCommand, summary: string) => void;
}) {
  return (
    <section aria-label="Pending invitations" className="flex flex-col gap-3">
      <h3 className="font-medium text-ink text-label">Pending invitations</h3>
      {invites.length === 0 ? (
        <p className="text-ink-subtle text-label">No pending invitations</p>
      ) : null}
      {invites.map((invite) => (
        <div
          className="flex flex-col gap-2 border-border border-b pb-3"
          key={invite.id}
        >
          <p className="text-ink text-label">
            {invite.invitingTeamName}
            {invite.channelName ? ` · #${invite.channelName}` : ""}
          </p>
          <p className="text-ink-subtle text-xs">{invitationStatus(invite)}</p>
          {invite.canAccept && canInvite ? (
            <Button
              onClick={() =>
                onReview(
                  {
                    _tag: "Accept",
                    inviteId: invite.id,
                    channelName: invite.channelName ?? "",
                    isPrivate: true,
                  },
                  `Accept invitation from ${invite.invitingTeamName}`
                )
              }
              size="mail"
              variant="line"
            >
              Review acceptance
            </Button>
          ) : null}
          {invite.pendingTeams.map((team) => (
            <div className="flex flex-wrap items-center gap-2" key={team.id}>
              <span className="mr-auto text-ink-subtle text-xs">
                {team.name} · Awaiting approval
              </span>
              <Button
                onClick={() =>
                  onReview(
                    {
                      _tag: "Decline",
                      inviteId: invite.id,
                      targetTeam: team.id,
                    },
                    `Decline ${team.name} for #${invite.channelName ?? "channel"}`
                  )
                }
                size="mail"
                variant="line"
              >
                Decline
              </Button>
              <Button
                onClick={() =>
                  onReview(
                    {
                      _tag: "Approve",
                      inviteId: invite.id,
                      targetTeam: team.id,
                    },
                    `Approve ${team.name} for #${invite.channelName ?? "channel"}`
                  )
                }
                size="mail"
                variant="brand"
              >
                Approve
              </Button>
            </div>
          ))}
        </div>
      ))}
    </section>
  );
}
