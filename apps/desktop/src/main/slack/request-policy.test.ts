import { describe, expect, test } from "bun:test";
import { connectAllows, isSlackPage, readOnlyBlocks } from "./request-policy";

describe("slack request policy", () => {
  test("token windows load pages and assets but never call Slack", () => {
    expect({
      page: readOnlyBlocks("https://app.slack.com/robots.txt", "GET"),
      client: readOnlyBlocks("https://app.slack.com/client", "GET"),
      asset: readOnlyBlocks("https://a.slack-edge.com/app.js", "GET"),
      readApi: readOnlyBlocks(
        "https://app.slack.com/api/conversations.history",
        "GET"
      ),
      writeApi: readOnlyBlocks(
        "https://acme.slack.com/api/conversations.mark",
        "POST"
      ),
      socket: readOnlyBlocks("wss://wss-primary.slack.com/", "GET"),
      beacon: readOnlyBlocks("https://slack.com/beacon/timing", "GET"),
      telemetry: readOnlyBlocks("https://slackb.com/traces/v1", "GET"),
      post: readOnlyBlocks("https://app.slack.com/client", "POST"),
      junk: readOnlyBlocks("not a url", "GET"),
    }).toEqual({
      page: false,
      client: false,
      asset: false,
      readApi: true,
      writeApi: true,
      socket: true,
      beacon: true,
      telemetry: true,
      post: true,
      junk: true,
    });
  });

  test("hidden Slack windows stay on slack.com", () => {
    expect([
      isSlackPage("https://app.slack.com/client"),
      isSlackPage("https://slack.com/signin"),
      isSlackPage("https://evilslack.com/"),
      isSlackPage("http://app.slack.com/"),
      isSlackPage("slack://open"),
    ]).toEqual([true, true, false, false, false]);
  });

  test("the connect window allows sign-in pages and the app only", () => {
    const app = ["https://app.avazal.com", "app://avazal"];
    expect([
      connectAllows("https://accounts.google.com/o/oauth2", app),
      connectAllows("http://localhost:3005/chat", app),
      connectAllows("app://avazal/chat", app),
      connectAllows("http://evil.example/", app),
      connectAllows("slack://open", app),
      connectAllows("file:///etc/passwd", app),
    ]).toEqual([true, true, true, false, false, false]);
  });
});
