import { canvasHandlers } from "./canvas-handlers";
import { channelHandlers } from "./channel-handlers";
import { commandHandlers } from "./command-handlers";
import { connectHandlers } from "./connect-handlers";
import { listColumnHandlers } from "./list-column-handlers";
import { listHandlers } from "./list-handlers";
import { messageHandlers } from "./message-handlers";
import { personalHandlers } from "./personal-handlers";
import type { SlackHandlers } from "./slack-handler";
import { timeZoneHandlers } from "./time-zone-handlers";

export const slackHandlers: SlackHandlers = {
  ...personalHandlers,
  ...timeZoneHandlers,
  ...listHandlers,
  ...listColumnHandlers,
  ...canvasHandlers,
  ...messageHandlers,
  ...channelHandlers,
  ...connectHandlers,
  ...commandHandlers,
};
