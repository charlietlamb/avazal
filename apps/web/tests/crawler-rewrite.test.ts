import { describe, expect, test } from "bun:test";
import {
  CRAWLER_AGENT,
  crawlerRewrites,
  SHARED_OBJECT_PATH,
} from "../scripts/crawler-rewrite";

const crawler = new RegExp(CRAWLER_AGENT);
const sharedObject = new RegExp(SHARED_OBJECT_PATH);

describe("crawler rewrite", () => {
  test.each([
    "Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)",
    "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)",
    "Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)",
    "Twitterbot/1.0",
    "LinkedInBot/1.0 (compatible; Mozilla/5.0; Apache-HttpClient +http://www.linkedin.com)",
    "WhatsApp/2.23.20.0 A",
  ])("sends link unfurlers to the card: %s", (agent) => {
    expect(crawler.test(agent)).toBe(true);
  });

  test("leaves browsers on the app", () => {
    expect(
      crawler.test(
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36"
      )
    ).toBe(false);
  });

  test("matches a shared object page and nothing below it", () => {
    expect("/o/tsk_abc123".replace(sharedObject, "$1")).toBe("tsk_abc123");
    expect(sharedObject.test("/o/tsk_abc123/")).toBe(true);
    expect(sharedObject.test("/o/tsk_abc123/edit")).toBe(false);
    expect(sharedObject.test("/o/")).toBe(false);
    expect(sharedObject.test("/settings/o/tsk_abc123")).toBe(false);
  });

  test("proxies to the API's Open Graph route", () => {
    expect(crawlerRewrites("https://api.avazal.com")).toEqual([
      {
        src: SHARED_OBJECT_PATH,
        has: [{ type: "header", key: "user-agent", value: CRAWLER_AGENT }],
        dest: "https://api.avazal.com/v1/og/$1",
      },
    ]);
  });
});
