const CLIENT = /^\/client\/([^/]+)(?:\/([^/]+))?/;
const ARCHIVE = /^\/archives\/([^/]+)(?:\/p(\d{10})(\d{6}))?/;
const WORKSPACE = /^([a-z0-9-]+)(?:\.enterprise)?\.slack\.com$/;
const ENTITY = /&(amp|lt|gt);/g;
const ENTITIES: Readonly<Record<string, string>> = {
  amp: "&",
  lt: "<",
  gt: ">",
};

export const escapeMrkdwn = (text: string) =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

export const unescapeMrkdwn = (text: string) =>
  text.replace(ENTITY, (_, name: string) => ENTITIES[name] ?? "");

export const slackRedirectUrl = (
  team: string,
  channel: string,
  messageTs?: string
) =>
  `https://slack.com/app_redirect?${new URLSearchParams({
    team,
    channel,
    ...(messageTs === undefined ? {} : { message_ts: messageTs }),
  })}`;

export const slackConversationUrl = (
  domain: string,
  conversation: string,
  message: string | null,
  thread?: string
) =>
  `https://${domain}.slack.com/archives/${conversation}${message === null ? "" : `/p${message.replace(".", "")}`}${thread === undefined ? "" : `?thread_ts=${thread}`}`;

export const parseSlackLink = (raw: string) => {
  if (!URL.canParse(raw)) {
    return null;
  }
  const url = new URL(raw);
  if (url.protocol !== "https:" || url.username || url.password || url.port) {
    return null;
  }
  const client =
    url.hostname === "app.slack.com" ? CLIENT.exec(url.pathname) : null;
  const domain = WORKSPACE.exec(url.hostname)?.[1];
  const archive = domain ? ARCHIVE.exec(url.pathname) : null;
  const redirect =
    url.hostname === "slack.com" && url.pathname === "/app_redirect";
  if (!(client || archive || redirect)) {
    return null;
  }
  const archived =
    archive?.[2] && archive[3] ? `${archive[2]}.${archive[3]}` : null;
  return {
    team: client?.[1] ?? url.searchParams.get("team"),
    domain: archive ? (domain ?? null) : null,
    channel: client?.[2] ?? archive?.[1] ?? url.searchParams.get("channel"),
    message: redirect ? url.searchParams.get("message_ts") : archived,
    thread: url.searchParams.get("thread_ts"),
  };
};
