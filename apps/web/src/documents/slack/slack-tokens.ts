import { slackTokenParts } from "@avazal/slack/canvas/canvas-tokens";
import {
  type InlineRefTone,
  inlineRefClass,
} from "@avazal/ui/lib/text/inline-ref";
import { slackDate } from "@/chat/slack-date";

const EPOCH = /^\d+$/;
const CALENDAR_DAY = /^slack_date:(\d{4})-(\d{2})-(\d{2})$/;
const CALENDAR_DAY_FORMAT = "{date_pretty}";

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

const readCalendarDay = (target: string): SlackToken => {
  const [, year = "", month = "", day = ""] = CALENDAR_DAY.exec(target) ?? [];
  const at = new Date(Number(year), Number(month) - 1, Number(day));
  return {
    kind: "date",
    at:
      at.getDate() === Number(day) && at.getMonth() === Number(month) - 1
        ? at
        : null,
    format: CALENDAR_DAY_FORMAT,
    fallback: target.slice("slack_date:".length),
  };
};

export const readSlackToken = (raw: string): SlackToken => {
  const { target, label } = slackTokenParts(raw);
  if (target.startsWith("slack_date:")) {
    return readCalendarDay(target);
  }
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

const channelName = (
  token: { readonly id: string; readonly label: string | undefined },
  labels: SlackTokenLabels
) => labels.channel(token.id) ?? token.label ?? token.id;

export const slackTokenText = (
  token: SlackToken,
  labels: SlackTokenLabels,
  now: Date
): string => {
  switch (token.kind) {
    case "member":
      return `@${labels.member(token.id) ?? token.label ?? token.id}`;
    case "channel":
      return `#${channelName(token, labels)}`;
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

const slackTokenTone = (token: SlackToken): InlineRefTone => {
  switch (token.kind) {
    case "broadcast":
      return "attention";
    case "member":
    case "group":
      return "mention";
    default:
      return "ref";
  }
};

export interface SlackTokenFace {
  readonly className: string;
  readonly icon: string | null;
  readonly label: string;
}

export const slackTokenFace = (
  token: SlackToken,
  labels: SlackTokenLabels,
  now: Date
): SlackTokenFace => {
  if (token.kind === "channel") {
    return {
      className: inlineRefClass(),
      icon: "#",
      label: channelName(token, labels),
    };
  }
  return {
    className: inlineRefClass(slackTokenTone(token)),
    icon: null,
    label: slackTokenText(token, labels, now),
  };
};
