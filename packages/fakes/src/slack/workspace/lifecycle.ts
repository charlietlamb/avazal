import type { FakeEvent } from "../messages/messages";
import {
  audienceOf,
  conversationOf,
  isPublic,
  nextTs,
  revokeTokens,
  type WorkspaceState,
} from "./workspace-state";

interface Membership {
  readonly channel: string;
  readonly user: string;
}

const moveMember = (
  workspace: WorkspaceState,
  now: number,
  input: Membership,
  join: boolean
) => {
  const conversation = conversationOf(workspace, input.channel);
  const before = audienceOf(workspace, conversation);
  const ts = nextTs(workspace, now);
  if (join) {
    conversation.members.add(input.user);
  } else {
    conversation.members.delete(input.user);
  }
  conversation.messages.push({
    type: "message",
    subtype: join ? "channel_join" : "channel_leave",
    ts,
    user: input.user,
    text: `<@${input.user}> has ${join ? "joined" : "left"} the channel`,
  });
  return { conversation, before, ts };
};

export const changeMembership = (
  workspace: WorkspaceState,
  now: number,
  input: Membership,
  join: boolean
): FakeEvent => {
  const { conversation, before, ts } = moveMember(workspace, now, input, join);
  const after = audienceOf(workspace, conversation);
  return {
    event: {
      type: join ? "member_joined_channel" : "member_left_channel",
      user: input.user,
      channel: conversation.id,
      channel_type: isPublic(conversation) ? "C" : "G",
      team: workspace.team.id,
      event_ts: ts,
    },
    userIds: [...new Set([...before, ...after])],
  };
};

export const selfLeave = (
  workspace: WorkspaceState,
  now: number,
  input: Membership
): FakeEvent => {
  const { conversation, ts } = moveMember(workspace, now, input, false);
  return {
    event: {
      type: isPublic(conversation) ? "channel_left" : "group_left",
      channel: conversation.id,
      actor_id: input.user,
      event_ts: ts,
    },
    userIds: [input.user],
  };
};

export const changeSharing = (
  workspace: WorkspaceState,
  now: number,
  input: { readonly channel: string; readonly team: string },
  shared: boolean
): FakeEvent => {
  const conversation = conversationOf(workspace, input.channel);
  for (const user of workspace.users.values()) {
    if (user.team_id === input.team) {
      if (shared) {
        conversation.members.add(user.id);
      } else {
        conversation.members.delete(user.id);
      }
    }
  }
  conversation.externalHost = shared ? input.team : null;
  const event_ts = nextTs(workspace, now);
  return {
    event: shared
      ? {
          type: "channel_shared",
          connected_team_id: input.team,
          channel: conversation.id,
          event_ts,
        }
      : {
          type: "channel_unshared",
          previously_connected_team_id: input.team,
          channel: conversation.id,
          is_ext_shared: false,
          event_ts,
        },
    userIds: audienceOf(workspace, conversation),
  };
};

export const tokensRevoked = (
  workspace: WorkspaceState,
  now: number,
  userId: string
): FakeEvent => ({
  event: {
    type: "tokens_revoked",
    tokens: { oauth: [userId], bot: [] },
    event_ts: nextTs(workspace, now),
  },
  userIds: [userId],
});

export const revokeUser = (
  workspace: WorkspaceState,
  now: number,
  userId: string
): FakeEvent => {
  revokeTokens(workspace, (token) => token.userId === userId);
  return tokensRevoked(workspace, now, userId);
};
