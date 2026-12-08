import type { InboxItem } from "../schema/inbox";
import { safe } from "../triggers/slack-owner-text";

export const inboxDmUrl = (site: string, ask: string) => {
  const url = new URL("/inbox", site);
  url.searchParams.set("open", ask);
  return url.href;
};

export const inboxDmText = (
  { asker, place, title }: Pick<InboxItem, "asker" | "place" | "title">,
  url: string
) => {
  const who = safe(asker.name ?? "", 60) || "Someone";
  const where = safe(place.name, 80);
  return [
    `*${who}* needs you${where === "" ? "" : ` in ${where}`}`,
    `> ${safe(title, 180)}`,
    `<${url}|Open in Avazal>`,
  ].join("\n");
};
