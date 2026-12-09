import { WORKSPACE_PATHS } from "@avazal/schema/public/workspace-path";
import type { Block } from "@avazal/schema/slack/blocks";
import type { BotMessage, TurnOnCard } from "@avazal/schema/slack/messages";
import { escapeMrkdwn } from "@avazal/search/text/slack";
import { callValue } from "./intents";
import { clip, escapedClip, linked, linkUrl, markup, plain } from "./text";

const NAME_MAX = 80;
const SENTENCE_MAX = 2000;

const issueLink = ({ key, url }: NonNullable<TurnOnCard["issue"]>) => {
  const label = escapeMrkdwn(clip(key, NAME_MAX));
  const href = linkUrl(url);
  return href === undefined ? label : linked(href, label);
};

const issueOf = ({ issue }: TurnOnCard) =>
  issue === undefined ? "" : ` while working on ${issueLink(issue)}`;

const summaryOf = ({ agentName, issue }: TurnOnCard) =>
  issue === undefined
    ? `${agentName} added a rule`
    : `${agentName} added a rule while working on ${issue.key}`;

export const renderTurnOn = (
  card: TurnOnCard,
  links: { readonly web: string }
): BotMessage => {
  const agent = escapedClip(card.agentName, NAME_MAX);
  const { id } = card.trigger;
  const blocks: readonly Block[] = [
    {
      type: "section",
      block_id: "turn-on",
      text: markup(
        `${agent} added a rule${issueOf(card)}. It stays off until you turn it on.`,
        3000
      ),
    },
    {
      type: "section",
      block_id: "turn-on-rule",
      text: markup(
        `*${escapedClip(card.trigger.name, NAME_MAX)}*\n${escapedClip(card.trigger.sentence, SENTENCE_MAX)}`,
        3000
      ),
    },
    {
      type: "actions",
      block_id: "turn-on-actions",
      elements: [
        {
          type: "button",
          action_id: "Call:turn-on",
          text: plain("Turn on", 75),
          value: callValue({
            tool: "triggers_update",
            input: { id, enabled: true },
          }),
          style: "primary",
        },
        {
          type: "button",
          action_id: "link:edit",
          text: plain("Edit", 75),
          url: `${links.web}${WORKSPACE_PATHS.triggers}?trigger=${encodeURIComponent(id)}`,
        },
        {
          type: "button",
          action_id: "Call:delete",
          text: plain("Delete", 75),
          value: callValue({
            tool: "triggers_delete",
            input: { id },
          }),
        },
      ],
    },
    {
      type: "context",
      block_id: "turn-on-note",
      elements: [
        markup(
          `Added by ${agent} · agents can write rules but can't turn them on`,
          2000
        ),
      ],
    },
  ];
  return { text: escapedClip(summaryOf(card), 3000), blocks };
};
