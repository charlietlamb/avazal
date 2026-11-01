import { mentionClass } from "@avazal/ui/lib/mention";
import { pillClass } from "@avazal/ui/lib/pill";
import { slackDate } from "@/chat/slack-date";

export const SLACK_TOKEN =
  /<(?:[@#][A-Z0-9]+|!(?:here|channel|everyone)|!(?:subteam|date)\^[^<>|\n]+)(?:\|[^<>\n]*)?>/g;

const EPOCH = /^\d+$/;

export type SlackToken =
  | {
      readonly kind: "member" | "channel" | "group";
      readonly id: string;
      readonly label: string | undefined;
    }
  | { readonly kind: "broadcast"; readonly range: string }
  | {
      readonly kind: "date";
      readonly at: Date | null;
      readonly format: string;
      readonly fallback: string | undefined;
    };

export interface SlackTokenLabels {
  readonly channel: (id: string) => string | undefined;
  readonly member: (id: string) => string | undefined;
}

export const NO_LABELS: SlackTokenLabels = {
  channel: () => undefined,
  member: () => undefined,
};

const readDate = (target: string, label: string | undefined): SlackToken => {
  const [, epoch = "", format = ""] = target.split("^");
  return {
    kind: "date",
    at: EPOCH.test(epoch) ? new Date(Number(epoch) * 1000) : null,
    format,
    fallback: label,
  };
};

export const readSlackToken = (raw: string): SlackToken => {
  const content = raw.slice(1, -1);
  const bar = content.indexOf("|");
  const target = bar === -1 ? content : content.slice(0, bar);
  const label = bar === -1 ? undefined : content.slice(bar + 1);
  if (target.startsWith("@")) {
    return { kind: "member", id: target.slice(1), label };
  }
  if (target.startsWith("#")) {
    return { kind: "channel", id: target.slice(1), label };
  }
  if (target.startsWith("!subteam^")) {
    return { kind: "group", id: target.slice("!subteam^".length), label };
  }
  if (target.startsWith("!date^")) {
    return readDate(target, label);
  }
  return { kind: "broadcast", range: target.slice(1) };
};

const dateText = (
  token: Extract<SlackToken, { kind: "date" }>,
  now: Date
): string => {
  const fallback = token.fallback ?? token.at?.toISOString() ?? token.format;
  return token.at === null
    ? fallback
    : slackDate(token.format, token.at, now, fallback);
};

export const slackTokenText = (
  token: SlackToken,
  labels: SlackTokenLabels,
  now: Date
): string => {
  switch (token.kind) {
    case "member":
      return `@${labels.member(token.id) ?? token.label ?? token.id}`;
    case "channel":
      return `#${labels.channel(token.id) ?? token.label ?? token.id}`;
    case "group":
      return token.label ?? "@group";
    case "broadcast":
      return `@${token.range}`;
    case "date":
      return dateText(token, now);
    default:
      return "";
  }
};

export const slackTokenClass = (token: SlackToken): string => {
  if (token.kind === "date") {
    return pillClass({ variant: "inline" }, "pl-1.5");
  }
  return mentionClass(token.kind === "broadcast" ? "attention" : "mention");
};
