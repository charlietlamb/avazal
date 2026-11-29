import type { FakeEvent, FakePostInput, Posted } from "../messages/messages";
import { mentioned } from "./agents";
import type { WorkspaceState } from "./workspace-state";

export const FAKE_BOT_USER = "U0AVAZALBOT";

const botHolds = (workspace: WorkspaceState) =>
  [...workspace.tokens.values()].some(
    (token) =>
      token.userId === FAKE_BOT_USER &&
      token.appId !== undefined &&
      !token.revoked
  );

export const botEvents = (
  workspace: WorkspaceState,
  input: FakePostInput,
  posted: Posted
): readonly FakeEvent[] => {
  const conversation = workspace.conversations.get(posted.channel);
  if (
    conversation === undefined ||
    input.user === FAKE_BOT_USER ||
    posted.message.bot_id !== undefined ||
    !conversation.members.has(FAKE_BOT_USER) ||
    !botHolds(workspace)
  ) {
    return [];
  }
  const bot = { userIds: [FAKE_BOT_USER], bot: true } as const;
  if (conversation.kind === "im") {
    return [{ ...posted.emitted, ...bot }];
  }
  if (!mentioned(input, posted.message).has(FAKE_BOT_USER)) {
    return [];
  }
  return [
    {
      ...bot,
      event: {
        ...posted.message,
        type: "app_mention",
        channel: posted.channel,
        event_ts: posted.ts,
      },
    },
  ];
};
