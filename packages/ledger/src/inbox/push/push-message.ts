import { keyedLinks, type Link } from "../../agent/agent-message";
import type { InboxItem, ShownAs } from "../../schema/inbox";
import type { IntakeKind } from "../../sources/source-kind";
import type { PushMode } from "./push-plan";

export type PushItem = Pick<
  InboxItem,
  "ask" | "asker" | "openUrl" | "place" | "shownAs" | "title"
>;

export const PUSH_ITEMS = 8;

const MAX_TITLE = 500;

const INSTRUCTION: Record<PushMode, string> = {
  realtime: "Tell me who needs me right now and what for.",
  digest: "Give me my morning rundown of what needs me today.",
};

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

export const pushMessage = (
  mode: PushMode,
  items: readonly PushItem[],
  sources: ReadonlyMap<string, string>,
  site: string
) => {
  const { links, key } = keyedLinks();
  const shown = items.slice(0, PUSH_ITEMS);
  const more = items.length - shown.length;
  const event = {
    event: mode === "digest" ? "Morning digest" : "Needs you now",
    to: "owner",
    items: shown.map((item) => ({
      who: item.asker.name ?? "someone",
      needs: NEEDS[item.shownAs ?? "reply"],
      where: item.place.source === "gmail" ? "email" : (item.place.name ?? ""),
      said: item.title.slice(0, MAX_TITLE),
      source: key(
        linkable(
          sources.get(item.ask) ?? item.openUrl,
          SOURCE[item.place.source]
        )
      ),
      avazal: key(linkable(inboxUrl(site, item.ask), "Avazal")),
    })),
    ...(more > 0
      ? { more, inbox: key(linkable(inboxUrl(site), "Avazal")) }
      : {}),
  };
  return {
    instruction: INSTRUCTION[mode],
    event,
    links,
    lines: shown.length + 2,
  };
};
