import type { Block } from "@avazal/schema/slack/blocks";
import type { BotMessage } from "@avazal/schema/slack/messages";
import { clip, escaped, markup, plain } from "./text";

export interface Welcome {
  readonly firstName: string | undefined;
  readonly homeUrl: string | undefined;
  readonly workspaceName: string;
}

const NAME_MAX = 80;

const name = (value: string) => escaped(clip(value.trim(), NAME_MAX));

const greetingOf = (welcome: Welcome) => {
  const first = welcome.firstName?.trim();
  const hi = first === undefined || first === "" ? "Hi" : `Hi ${name(first)}`;
  return `${hi}, Avazal is set up in ${name(welcome.workspaceName)}.`;
};

export const renderWelcome = (
  welcome: Welcome,
  links: { readonly web: string }
): BotMessage => {
  const greeting = greetingOf(welcome);
  const blocks: readonly Block[] = [
    { type: "section", block_id: "welcome", text: markup(greeting, 3000) },
    {
      type: "section",
      block_id: "welcome-body",
      text: markup(
        "Your Home tab lists the asks you still owe a reply to. Claim one with a reaction, and when the fix ships I'll draft the reply for you to send. Nothing is posted in a channel unless you turn it on.",
        3000
      ),
    },
    {
      type: "actions",
      block_id: "welcome-actions",
      elements: [
        ...(welcome.homeUrl === undefined
          ? []
          : [
              {
                type: "button" as const,
                action_id: "link:open-home",
                text: plain("Open Home", 75),
                url: welcome.homeUrl,
                style: "primary" as const,
              },
            ]),
        {
          type: "button",
          action_id: "link:notifications",
          text: plain("Choose what I DM you", 75),
          url: `${links.web}/settings/notifications`,
        },
      ],
    },
    {
      type: "context",
      block_id: "welcome-note",
      elements: [
        markup(
          "Only you got this. Teammates hear from Avazal once they open its Home tab.",
          2000
        ),
      ],
    },
  ];
  return { text: greeting, blocks };
};

export const slackHomeUrl = (teamId: string, appId: string) =>
  `slack://app?team=${encodeURIComponent(teamId)}&id=${encodeURIComponent(appId)}&tab=home`;
