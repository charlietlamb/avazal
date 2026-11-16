import { ChatRejected } from "@avazal/schema/chat/api/chat";
import type { ConnectInvitation } from "@avazal/schema/chat/connections/connect-invitation";
import { ExternalId } from "@avazal/schema/chat/ids";
import type { ConnectBackend } from "@/chat/api/slack-connect-api";
import type { DialogState } from "@/components/dev/chat/scenes/chat-dialog-scenes";
import { pending } from "@/components/dev/settle";
import { ApiError } from "@/lib/network/api";

const DAY = 86_400;
const now = Math.floor(Date.now() / 1000);
const home = { id: ExternalId.make("T1"), name: "Avazal", domain: "avazal" };
const partner = {
  id: ExternalId.make("T2"),
  name: "Avazal Partner",
  domain: "avazal-partner",
};
const dana = {
  id: ExternalId.make("U2"),
  name: "Dana Reyes",
  email: "dana@partner.co",
  avatarUrl: null,
};
const parity = {
  id: ExternalId.make("U1"),
  name: "Parity Tester",
  email: "charlielambdev@gmail.com",
  avatarUrl: null,
};

const invitation = (
  fields: Partial<ConnectInvitation> & Pick<ConnectInvitation, "id">
): ConnectInvitation => ({
  direction: "outgoing",
  kind: "channel",
  state: "awaitingAcceptance",
  channel: { id: ExternalId.make("C1"), name: "parity-connect" },
  team: home,
  invitedBy: parity,
  introducedBy: null,
  recipientEmail: null,
  viaLink: false,
  postingOnly: true,
  message: null,
  sentAt: now - 2 * DAY,
  expiresAt: now + 12 * DAY,
  acceptances: [],
  ...fields,
});

const INVITATIONS: readonly ConnectInvitation[] = [
  invitation({
    id: ExternalId.make("I1"),
    direction: "incoming",
    state: "awaitingApproval",
    team: partner,
    invitedBy: dana,
    postingOnly: false,
    message: "Let’s run launch planning in one place.",
    acceptances: [
      {
        team: home,
        person: parity,
        acceptedAt: now - DAY,
        state: "awaitingApproval",
        reviews: [
          { team: partner, state: "approved" },
          { team: home, state: "waiting" },
        ],
      },
    ],
  }),
  invitation({
    id: ExternalId.make("I2"),
    recipientEmail: "sam@partner.co",
  }),
  invitation({
    id: ExternalId.make("I3"),
    kind: "dm",
    channel: null,
    state: "connected",
    postingOnly: null,
    acceptances: [
      {
        team: partner,
        person: dana,
        acceptedAt: now - 5 * DAY,
        state: "connected",
        reviews: [
          { team: home, state: "approved" },
          { team: partner, state: "approved" },
        ],
      },
    ],
  }),
  invitation({
    id: ExternalId.make("I4"),
    channel: { id: ExternalId.make("C2"), name: "sbprobe-read-3656" },
    state: "revoked",
    viaLink: true,
    postingOnly: false,
    expiresAt: now - DAY,
  }),
];

export const connectFixture = (state: DialogState): ConnectBackend => ({
  invitations: () => Promise.resolve(INVITATIONS),
  read: () => {
    if (state === "failed") {
      return Promise.reject(
        new ApiError(
          "/preview",
          422,
          new ChatRejected({
            reason: "Slack Connect isn’t installed for this workspace",
            recovery: "installSlackConnect",
          })
        )
      );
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
          invitingTeamId: partner.id,
          invitingTeamName: partner.name,
          canAccept: false,
          pendingTeams: [{ id: home.id, name: home.name }],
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
