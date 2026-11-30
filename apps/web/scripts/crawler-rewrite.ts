const CRAWLERS = [
  "Slackbot",
  "facebookexternalhit",
  "Twitterbot",
  "LinkedInBot",
  "Discordbot",
  "WhatsApp",
  "TelegramBot",
  "Applebot",
  "Googlebot",
  "bingbot",
  "redditbot",
  "Embedly",
];

export const CRAWLER_AGENT = `.*(${CRAWLERS.join("|")}).*`;

export const SHARED_OBJECT_PATH = "^/o/([^/]+)/?$";

export const crawlerRewrites = (apiOrigin: string) => [
  {
    src: SHARED_OBJECT_PATH,
    has: [{ type: "header" as const, key: "user-agent", value: CRAWLER_AGENT }],
    dest: `${new URL("/v1/og/", apiOrigin).href}$1`,
  },
];
