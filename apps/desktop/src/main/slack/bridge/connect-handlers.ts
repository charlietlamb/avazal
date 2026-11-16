import { Clock, Effect } from "effect";
import { callSlack } from "./call-slack";
import { toInvitations } from "./connect-invitations";
import { InvitesListed } from "./connect-wire";
import type { SlackHandlers } from "./slack-handler";

const INVITE_TYPES = JSON.stringify(["channel", "im"]);

export const connectHandlers: SlackHandlers<"ReadConnectInvitations"> = {
  ReadConnectInvitations: {
    resync: false,
    run: (teamId) =>
      Effect.gen(function* () {
        const listed = yield* callSlack(
          teamId,
          "connectInvites.list",
          { invite_types: INVITE_TYPES, include_invite_requests: "true" },
          InvitesListed
        );
        const now = (yield* Clock.currentTimeMillis) / 1000;
        return toInvitations(listed.connect_invites, now);
      }),
  },
};
