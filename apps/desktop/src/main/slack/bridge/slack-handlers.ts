import { channelHandlers } from "./channel-handlers";
import { commandHandlers } from "./command-handlers";
import { connectHandlers } from "./connect-handlers";
import { listHandlers } from "./list-handlers";
import { messageHandlers } from "./message-handlers";
import { personalHandlers } from "./personal-handlers";
import type { SlackHandlers } from "./slack-handler";

export const slackHandlers: SlackHandlers = {
  ...personalHandlers,
  ...listHandlers,
  ...messageHandlers,
  ...channelHandlers,
  ...connectHandlers,
  ...commandHandlers,
};
