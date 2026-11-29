import type { BotMessage } from "@avazal/schema/slack/messages";

const SECTION_LIMIT = 3000;

const section = (title: string, body: string): BotMessage => ({
  text: title,
  blocks: [
    {
      type: "section",
      text: {
        type: "mrkdwn",
        text: `*${title}*\n${body}`.slice(0, SECTION_LIMIT),
      },
    },
  ],
});

export const sentDm = (text: string) => section("Reply sent", text);

export const failedDm = (reason: string) =>
  section("Couldn't send your reply", `${reason} Your draft is still there.`);
