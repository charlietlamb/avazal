const CLIENT = /^\/client\/([^/]+)(?:\/([^/]+))?/;
const ARCHIVE = /^\/archives\/([^/]+)(?:\/p(\d{10})(\d{6}))?/;
const WORKSPACE = /^([a-z0-9-]+)\.slack\.com$/;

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
  return {
    team: client?.[1] ?? url.searchParams.get("team"),
    domain: archive ? (domain ?? null) : null,
    channel: client?.[2] ?? archive?.[1] ?? url.searchParams.get("channel"),
    thread:
      url.searchParams.get("thread_ts") ??
      (archive?.[2] && archive[3] ? `${archive[2]}.${archive[3]}` : null),
  };
};
