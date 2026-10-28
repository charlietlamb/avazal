import { parseSlackLink } from "@avazal/schema/slack-link";
import { validateChatSearch } from "@/chat/chat-view";

const APP_HOSTS = new Set(["avazal.com", "www.avazal.com", "app.avazal.com"]);

export const chatLinkTarget = (raw: string, ownHost: string | null = null) => {
  const slack = parseSlackLink(raw);
  if (slack !== null) {
    return { provider: "slack" as const, link: slack };
  }
  if (!URL.canParse(raw)) {
    return null;
  }
  const url = new URL(raw);
  if (
    url.username ||
    url.password ||
    !(
      url.protocol === "https:" ||
      (url.host === ownHost && ["http:", "avazal:"].includes(url.protocol))
    ) ||
    !(APP_HOSTS.has(url.host) || url.host === ownHost) ||
    url.pathname !== "/chat"
  ) {
    return null;
  }
  const search = validateChatSearch(Object.fromEntries(url.searchParams));
  return search.conversation ? { provider: "avazal" as const, search } : null;
};
