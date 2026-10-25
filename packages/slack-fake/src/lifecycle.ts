import type { FakeEvent } from "./messages";
import {
  audienceOf,
  conversationOf,
  isPublic,
  liveTokenHolders,
  nextTs,
  revokeTokens,
  type WorkspaceState,
} from "./workspace-state";

export const changeMembership = (
  workspace: WorkspaceState,
  now: number,
  input: { readonly channel: string; readonly user: string },
  join: boolean
): FakeEvent => {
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

export const uninstallApp = (
  workspace: WorkspaceState,
  now: number
): FakeEvent => {
  const userIds = [...liveTokenHolders(workspace)];
  workspace.installed = false;
  revokeTokens(workspace, () => true);
  return {
    event: { type: "app_uninstalled", event_ts: nextTs(workspace, now) },
    userIds,
  };
};
