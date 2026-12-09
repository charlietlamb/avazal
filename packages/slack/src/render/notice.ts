import type { BotMessage } from "@avazal/schema/slack/messages";
import { escapeMrkdwn } from "@avazal/search/text/slack";
import { markup, plain } from "./text";

export interface Notice {
  readonly body: string;
  readonly title: string;
  readonly url: string;
}

export const renderNotice = ({ title, body, url }: Notice): BotMessage => ({
  text: title,
  blocks: [
    {
      type: "section",
      text: markup(`*${escapeMrkdwn(title)}*\n${body}`, 3000),
    },
    {
      type: "actions",
      elements: [
        {
          type: "button",
          action_id: "link:open-notice",
          text: plain("Open in Avazal", 75),
          url,
        },
      ],
    },
  ],
});
