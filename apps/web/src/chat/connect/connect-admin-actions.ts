import type {
  ConnectCommand,
  ConnectInvite,
} from "@avazal/schema/chat/connections/connect";

export interface ConnectAction {
  readonly command: ConnectCommand;
  readonly key: string;
  readonly label: string;
  readonly summary: string;
  readonly variant: "brand" | "line";
}

export const connectActions = (
  invite: ConnectInvite | undefined,
  canInvite: boolean
): readonly ConnectAction[] => {
  if (invite === undefined) {
    return [];
  }
  const channel = `#${invite.channelName ?? "channel"}`;
  const accept: readonly ConnectAction[] =
    invite.canAccept && canInvite
      ? [
          {
            key: "accept",
            label: "Review acceptance",
            variant: "brand",
            summary: `Accept invitation from ${invite.invitingTeamName}`,
            command: {
              _tag: "Accept",
              inviteId: invite.id,
              channelName: invite.channelName ?? "",
              isPrivate: true,
            },
          },
        ]
      : [];
  return [
    ...accept,
    ...invite.pendingTeams.flatMap((team): ConnectAction[] => [
      {
        key: `decline-${team.id}`,
        label: `Decline ${team.name}`,
        variant: "line",
        summary: `Decline ${team.name} for ${channel}`,
        command: { _tag: "Decline", inviteId: invite.id, targetTeam: team.id },
      },
      {
        key: `approve-${team.id}`,
        label: `Approve ${team.name}`,
        variant: "brand",
        summary: `Approve ${team.name} for ${channel}`,
        command: { _tag: "Approve", inviteId: invite.id, targetTeam: team.id },
      },
    ]),
  ];
};
