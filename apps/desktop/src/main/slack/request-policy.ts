const READ_METHODS: ReadonlySet<string> = new Set(["GET", "HEAD"]);
const SLACK_DOMAIN = "slack.com";
const TELEMETRY_DOMAIN = "slackb.com";
const LOOPBACK_HOSTS: ReadonlySet<string> = new Set([
  "localhost",
  "127.0.0.1",
  "[::1]",
]);
const SIDE_EFFECT_PATH = /^\/(api|beacon|clog|track|metrics)(\/|$)/i;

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

export const connectAllows = (url: string, appOrigins: readonly string[]) => {
  const parsed = parseUrl(url);
  if (parsed === null) {
    return false;
  }
  return (
    parsed.protocol === "https:" ||
    appOrigins.some(
      (origin) => url === origin || url.startsWith(`${origin}/`)
    ) ||
    (parsed.protocol === "http:" && LOOPBACK_HOSTS.has(parsed.hostname))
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
