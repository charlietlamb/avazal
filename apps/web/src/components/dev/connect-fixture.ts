import { ExternalId } from "@avazal/schema/chat-ids";
import type { ConnectBackend } from "@/chat/slack-connect-api";
import { MailRequestError } from "@/mail/mail-api";
import type { DialogState } from "./chat-dialog-scenes";
export const connectFixture = (state: DialogState): ConnectBackend => ({
  read: () => {
    if (state === "failed") {
      return Promise.reject(new MailRequestError("/preview", 403));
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
      ? new Promise(() => undefined)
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
