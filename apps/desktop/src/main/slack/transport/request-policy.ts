const READ_METHODS: ReadonlySet<string> = new Set(["GET", "HEAD"]);
const SLACK_DOMAIN = "slack.com";
const TELEMETRY_DOMAIN = "slackb.com";
const CLIENT_HOST = "app.slack.com";
const SIDE_EFFECT_PATH = /^\/(api|beacon|clog|track|metrics)(\/|$)/i;
const PRESENCE_PATH =
  /^\/api\/(conversations\.mark|users\.setActive|users\.setPresence|subscriptions\.thread\.mark)(\/|$)/i;
const SOCKET_PROTOCOLS: ReadonlySet<string> = new Set(["ws:", "wss:"]);

const EMBEDDER_TOKEN = /\s(?:Electron|Avazal[^/]*)\/\S+/g;

export const browserAgent = (agent: string) =>
  agent.replace(EMBEDDER_TOKEN, "");

const parseUrl = (url: string) => (URL.canParse(url) ? new URL(url) : null);

const within = (host: string, domain: string) =>
  host === domain || host.endsWith(`.${domain}`);

export const isSlackPage = (url: string) => {
  const parsed = parseUrl(url);
  return (
    parsed !== null &&
    parsed.protocol === "https:" &&
    within(parsed.hostname, SLACK_DOMAIN)
  );
};

export const signInAllows = (url: string) =>
  parseUrl(url)?.protocol === "https:";

export const signedInPage = (url: string) => {
  const parsed = parseUrl(url);
  if (parsed === null || !isSlackPage(url)) {
    return false;
  }
  return (
    (parsed.hostname === CLIENT_HOST &&
      parsed.pathname.startsWith("/client")) ||
    parsed.pathname.startsWith("/ssb/redirect")
  );
};

export const readOnlyBlocks = (url: string, method: string) => {
  const parsed = parseUrl(url);
  if (parsed === null || !READ_METHODS.has(method.toUpperCase())) {
    return true;
  }
  if (parsed.protocol !== "https:") {
    return true;
  }
  return (
    within(parsed.hostname, TELEMETRY_DOMAIN) ||
    (within(parsed.hostname, SLACK_DOMAIN) &&
      SIDE_EFFECT_PATH.test(parsed.pathname))
  );
};

export const signInBlocks = (url: string) => {
  const parsed = parseUrl(url);
  if (parsed === null) {
    return true;
  }
  return (
    SOCKET_PROTOCOLS.has(parsed.protocol) ||
    (within(parsed.hostname, SLACK_DOMAIN) &&
      PRESENCE_PATH.test(parsed.pathname))
  );
};
