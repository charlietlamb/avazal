import { ExternalId } from "@avazal/schema/chat/ids";
import type { ConnectBackend } from "@/chat/api/slack-connect-api";
import type { DialogState } from "@/components/dev/chat/scenes/chat-dialog-scenes";
import { pending } from "@/components/dev/settle";
import { ApiError } from "@/lib/network/api";
export const connectFixture = (state: DialogState): ConnectBackend => ({
  read: () => {
    if (state === "failed") {
      return Promise.reject(new ApiError("/preview", 403));
    }
    return Promise.resolve({
      canInvite: true,
      nextCursor: null,
      invites: [
        {
          id: ExternalId.make("I1"),
          direction: "incoming",
          status: "sent",
          channelId: ExternalId.make("C1"),
          channelName: "parity-connect",
          invitingTeamId: ExternalId.make("T2"),
          invitingTeamName: "Avazal Partner",
          canAccept: false,
          pendingTeams: [{ id: ExternalId.make("T1"), name: "Avazal" }],
        },
      ],
    });
  },
  write: (_id, command) =>
    state === "pending"
      ? pending()
      : Promise.resolve({
          inviteId: ExternalId.make("I1"),
          channelId: null,
          state: (
            {
              Invite: "sent",
              Accept: "accepted",
              Approve: "approved",
              Decline: "declined",
            } as const
          )[command._tag],
        }),
  install: () => Promise.resolve(),
});
