import { clip } from "../../sources/github/authored";
import { MENTION } from "../../sources/slack/mapping/text-signals";
import type { SourceKind } from "../../sources/source-kind";
import type { EventBody } from "../../store/event-body";

const MAX_TITLE = 300;
const SLACK_USER = /^slack:user:([^:]+):([UW][A-Z0-9]+)$/;
const TOKEN = /<([@#!]?)([^>|]+)(?:\|([^>]*))?>/g;
const BROADCASTS = new Set(["here", "channel", "everyone"]);
const STYLE = /(^|[\s(])([*_~`])(\S(?:.*?\S)?)\2(?=$|[\s.,!?:;)])/g;
const ENTITY = /&(amp|lt|gt);/g;
const ENTITIES: Readonly<Record<string, string>> = {
  amp: "&",
  lt: "<",
  gt: ">",
};
const SPACE = /\s+/g;

type NameOf = (actor: string) => string | undefined;

const teamOf = (data: unknown) => {
  const team = (data as { teamId?: unknown } | undefined)?.teamId;
  return typeof team === "string" ? team : undefined;
};

const slackUser = (team: string, user: string) => `slack:user:${team}:${user}`;

export const mentionedActors = ({ text, data }: EventBody) => {
  const team = teamOf(data);
  return team === undefined || text === undefined
    ? []
    : Array.from(text.matchAll(MENTION), ([, user = ""]) =>
        slackUser(team, user)
      );
};

const LEADING = /^\s*<@([UW][A-Z0-9]+)(?:\|[^>]*)?>[\s,:]*/;

const withoutLeading = (text: string, user: string): string => {
  const match = LEADING.exec(text);
  return match?.[1] === user
    ? withoutLeading(text.slice(match[0].length), user)
    : text;
};

const tokenText =
  (team: string | undefined, nameOf: NameOf) =>
  (_: string, sigil: string, target: string, label?: string) => {
    switch (sigil) {
      case "@": {
        const name =
          label ??
          (team === undefined ? undefined : nameOf(slackUser(team, target)));
        return name === undefined ? "" : `@${name}`;
      }
      case "#":
        return label === undefined ? "" : `#${label}`;
      case "!":
        return label ?? (BROADCASTS.has(target) ? `@${target}` : "");
      default:
        return label ?? target;
    }
  };

const capitalized = (text: string) =>
  text.charAt(0).toUpperCase() + text.slice(1);

const slackTitle = (
  { text, data }: EventBody,
  addressee: string,
  nameOf: NameOf
) => {
  if (text === undefined) {
    return;
  }
  const user = SLACK_USER.exec(addressee)?.[2];
  const unaddressed = user === undefined ? text : withoutLeading(text, user);
  const plain = unaddressed
    .replace(TOKEN, tokenText(teamOf(data), nameOf))
    .replace(STYLE, "$1$3")
    .replace(ENTITY, (_, name: string) => ENTITIES[name] ?? "")
    .replace(SPACE, " ")
    .trim();
  return clip(MAX_TITLE)(unaddressed === text ? plain : capitalized(plain));
};

export const askTitle = (
  source: SourceKind,
  body: EventBody,
  addressee: string,
  nameOf: NameOf
) =>
  (source === "slack" ? slackTitle(body, addressee, nameOf) : undefined) ??
  body.title;
