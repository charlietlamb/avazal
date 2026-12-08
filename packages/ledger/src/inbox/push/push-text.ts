import type { InboxItem, ShownAs } from "../../schema/inbox";
import type { IntakeKind } from "../../sources/source-kind";
import { safe } from "../../triggers/slack-owner-text";

export type PushItem = Pick<
  InboxItem,
  "ask" | "asker" | "openUrl" | "place" | "shownAs" | "title"
>;

export const DIGEST_LINES = 8;

const SOURCE: Record<IntakeKind, string> = {
  slack: "Slack",
  gmail: "Email",
  github: "GitHub",
  generic: "Source",
};

const VERB: Record<ShownAs, string> = {
  decide: "needs your decision",
  reply: "asked you",
  tell: "is waiting for an update",
};

const LINKABLE = /^https:\/\/[^\s<>|]+$/;

export const inboxUrl = (site: string, ask?: string) => {
  const url = new URL("/inbox", site);
  if (ask !== undefined) {
    url.searchParams.set("open", ask);
  }
  return url.href;
};

const link = (url: string | undefined, label: string) =>
  url !== undefined && LINKABLE.test(url) ? [`<${url}|${label}>`] : [];

const whereOf = ({ source, name }: PushItem["place"]) => {
  if (source === "gmail") {
    return " by email";
  }
  const where = safe(name, 80);
  return where === "" ? "" : ` in ${where}`;
};

const headline = (item: PushItem) => {
  const who = safe(item.asker.name ?? "", 60) || "Someone";
  return `*${who}* ${VERB[item.shownAs ?? "reply"]}${whereOf(item.place)}`;
};

const links = (item: PushItem, site: string, prefix = "Open in ") =>
  [
    ...link(item.openUrl, `${prefix}${SOURCE[item.place.source]}`),
    ...link(inboxUrl(site, item.ask), "Avazal"),
  ].join(" · ");

const line = (item: PushItem, site: string) =>
  `• ${headline(item)}: ${safe(item.title, 120)} ${links(item, site, "")}`;

const plural = (count: number, noun: string) =>
  `${count} ${noun}${count === 1 ? "" : "s"}`;

export const realtimeText = (items: readonly PushItem[], site: string) => {
  const [only] = items;
  if (items.length === 1 && only !== undefined) {
    return [
      headline(only),
      `> ${safe(only.title, 180)}`,
      links(only, site),
    ].join("\n");
  }
  return [
    `*${plural(items.length, "thing")} need you*`,
    ...items.map((item) => line(item, site)),
  ].join("\n");
};

export const digestText = (items: readonly PushItem[], site: string) => {
  const shown = items.slice(0, DIGEST_LINES);
  const more = items.length - shown.length;
  return [
    `*Morning digest: ${plural(items.length, "item")} need${items.length === 1 ? "s" : ""} you*`,
    ...shown.map((item) => line(item, site)),
    ...(more > 0 ? link(inboxUrl(site), `${more} more in Avazal`) : []),
  ].join("\n");
};
