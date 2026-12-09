import { keyedLinks, type Link } from "../agent/agent-message";
import { plainText } from "../sources/slack/mapping/text-signals";
import { eventFor } from "./catalogue";
import type { Facts, Ticket } from "./decide";

const MAX_EVENT_TEXT = 2000;
const FIRE_LINES = 10;

type SlackFacts = NonNullable<Facts["slack"]>;

export interface FiredEvent {
  readonly channels?: readonly string[];
  readonly event: string;
  readonly link?: string;
  readonly repo?: string;
  readonly slack?: {
    readonly author?: string;
    readonly channel?: string;
    readonly reply: boolean;
    readonly text?: string;
  };
  readonly tickets: readonly Pick<Ticket, "key" | "title">[];
  readonly to: "owner" | "channel";
}

const slackFacts = ({
  reply,
  channelName,
  authorName,
  messageText,
}: SlackFacts): NonNullable<FiredEvent["slack"]> => ({
  reply,
  ...(authorName === undefined ? {} : { author: authorName }),
  ...(channelName === undefined ? {} : { channel: `#${channelName}` }),
  ...(messageText === undefined
    ? {}
    : {
        text: plainText(messageText, () => undefined).slice(0, MAX_EVENT_TEXT),
      }),
});

interface FireMessageInput {
  readonly cause: string;
  readonly channels?: readonly string[];
  readonly facts: Facts;
  readonly link: Link | undefined;
  readonly tickets: readonly Ticket[];
  readonly toOwner: boolean;
  readonly visible: boolean;
}

export const fireMessage = ({
  cause,
  channels = [],
  facts,
  link,
  tickets,
  toOwner,
  visible,
}: FireMessageInput) => {
  const { links, key } = keyedLinks();
  const slack = toOwner ? facts.slack : undefined;
  const linked = slack !== undefined && !visible ? undefined : key(link);
  const event: FiredEvent = {
    event: eventFor(cause)?.label ?? cause,
    to: toOwner ? "owner" : "channel",
    tickets: tickets.map((ticket) => ({
      key: ticket.key,
      title: ticket.title,
    })),
    ...(linked === undefined ? {} : { link: linked }),
    ...(toOwner && channels.length > 0 ? { channels } : {}),
    ...(facts.repo === undefined ? {} : { repo: facts.repo }),
    ...(slack === undefined
      ? {}
      : { slack: visible ? slackFacts(slack) : { reply: slack.reply } }),
  };
  return { event, links, lines: FIRE_LINES };
};
