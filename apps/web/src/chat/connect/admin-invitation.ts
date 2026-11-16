import type { ConnectInvite } from "@avazal/schema/chat/connections/connect";
import type {
  ConnectInvitation,
  ConnectInvitationState,
} from "@avazal/schema/chat/connections/connect-invitation";

const stateOf = (invite: ConnectInvite): ConnectInvitationState => {
  if (invite.pendingTeams.length > 0) {
    return "awaitingApproval";
  }
  switch (invite.status) {
    case "sent":
      return "awaitingAcceptance";
    case "revoked":
      return "revoked";
    case "expired":
      return "expired";
    default:
      return "unknown";
  }
};

export const fromAdminInvite = (invite: ConnectInvite): ConnectInvitation => ({
  id: invite.id,
  direction: invite.direction,
  kind: "channel",
  state: stateOf(invite),
  channel:
    invite.channelId === null
      ? null
      : { id: invite.channelId, name: invite.channelName },
  team: {
    id: invite.invitingTeamId,
    name: invite.invitingTeamName,
    domain: null,
  },
  invitedBy: null,
  introducedBy: null,
  recipientEmail: null,
  viaLink: false,
  postingOnly: null,
  message: null,
  sentAt: null,
  expiresAt: null,
  acceptances: [],
});
