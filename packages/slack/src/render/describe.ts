import type { BotMessage } from "@avazal/schema/slack/messages";
import { escapedClip, markup } from "./text";

const WORKSPACE_MAX = 80;

export const renderDescribeOff = (workspaceName: string): BotMessage => {
  const line = `Triggers aren't on for ${escapedClip(workspaceName, WORKSPACE_MAX)} yet. We'll let you know when they are.`;
  return {
    text: line,
    blocks: [
      {
        type: "section",
        block_id: "describe-off",
        text: markup(line, 3000),
      },
      {
        type: "context",
        block_id: "describe-off-note",
        elements: [markup("Nothing was saved", 2000)],
      },
    ],
  };
};
