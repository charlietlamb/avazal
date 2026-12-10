import { keyedLinks, type Link } from "../../agent/agent-message";
import type { InboxItem, ShownAs } from "../../schema/inbox";
import type { IntakeKind } from "../../sources/source-kind";

export type PushItem = Pick<
  InboxItem,
  "action" | "ask" | "asker" | "openUrl" | "place" | "shownAs" | "title"
>;

type Action = NonNullable<InboxItem["action"]>;

export const PUSH_ITEMS = 8;

const MAX_TITLE = 500;

const INSTRUCTION = "Tell me who needs me right now and what for.";

const SOURCE: Record<IntakeKind, string> = {
  slack: "Slack",
  gmail: "email",
  github: "GitHub",
  generic: "source",
};

const NEEDS: Record<ShownAs, string> = {
  decide: "a decision from you",
  reply: "a reply from you",
  tell: "waiting on you",
};

const STATUS: Partial<Record<Action, string>> = {
  changesRequested: "requested changes on your PR",
  inProgressIssue: "in progress, assigned to you",
  openPr: "your PR is open",
  urgentIssue: "urgent, assigned to you",
};

const whyOf = ({ action, shownAs }: PushItem) => {
  const status = action === undefined ? undefined : STATUS[action];
  return status === undefined
    ? { needs: NEEDS[shownAs ?? "reply"] }
    : { status };
};

const LINKABLE = /^https:\/\/[^\s<>|]+$/;

export const inboxUrl = (site: string, ask?: string) => {
  const url = new URL("/inbox", site);
  if (ask !== undefined) {
    url.searchParams.set("open", ask);
  }
  return url.href;
};

const linkable = (url: string | undefined, label: string): Link | undefined =>
  url !== undefined && LINKABLE.test(url) ? { url, label } : undefined;

export const pushMessage = (items: readonly PushItem[], site: string) => {
  const { links, key } = keyedLinks();
  const shown = items.slice(0, PUSH_ITEMS);
  const more = items.length - shown.length;
  const event = {
    event: "Needs you now",
    to: "owner",
    items: shown.map((item) => ({
      who: item.asker.name ?? "someone",
      ...whyOf(item),
      where: item.place.source === "gmail" ? "email" : (item.place.name ?? ""),
      said: item.title.slice(0, MAX_TITLE),
      source: key(linkable(item.openUrl, SOURCE[item.place.source])),
      avazal: key(linkable(inboxUrl(site, item.ask), "Avazal")),
    })),
    ...(more > 0
      ? { more, inbox: key(linkable(inboxUrl(site), "Avazal")) }
      : {}),
  };
  return {
    instruction: INSTRUCTION,
    event,
    links,
    lines: shown.length + 2,
  };
};
