import { describe, expect, test } from "bun:test";
import {
  browserAgent,
  isSlackPage,
  readOnlyBlocks,
  signedInPage,
  signInAllows,
  signInBlocks,
} from "./request-policy";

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

  test("the sign-in window never opens sockets or marks anything read", () => {
    expect([
      signInBlocks("https://avazal.slack.com/"),
      signInBlocks("https://avazal.slack.com/api/signin.confirmCode"),
      signInBlocks("https://accounts.google.com/o/oauth2"),
      signInBlocks("wss://wss-primary.slack.com/"),
      signInBlocks("https://app.slack.com/api/conversations.mark"),
      signInBlocks("https://acme.slack.com/api/users.setActive"),
      signInBlocks("not a url"),
    ]).toEqual([false, false, false, true, true, true, true]);
  });

  test("Slack pages see a plain Chrome user agent", () => {
    expect(
      browserAgent(
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Avazal Dev/0.1.0 Chrome/140.0.7339.41 Electron/38.0.0 Safari/537.36"
      )
    ).toBe(
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.7339.41 Safari/537.36"
    );
  });

  test("the sign-in window allows https pages only", () => {
    expect([
      signInAllows("https://avazal.slack.com/"),
      signInAllows("https://accounts.google.com/o/oauth2"),
      signInAllows("http://evil.example/"),
      signInAllows("slack://open"),
      signInAllows("file:///etc/passwd"),
    ]).toEqual([true, true, false, false, false]);
  });

  test("sign-in finishes when Slack heads for the client", () => {
    expect([
      signedInPage("https://app.slack.com/client/T0CB9435L4X"),
      signedInPage("https://avazal.slack.com/ssb/redirect"),
      signedInPage("https://avazal.slack.com/"),
      signedInPage("https://avazal.slack.com/client"),
      signedInPage("https://evil.example/client"),
    ]).toEqual([true, true, false, false, false]);
  });
});
