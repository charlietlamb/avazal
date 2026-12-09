import { expect, test } from "bun:test";
import { Effect, Option } from "effect";
import {
  slackPermalink,
  slackSource,
  withPermalinks,
} from "../../src/triggers/slack-permalink";
import { SlackSender, SlackSenderOff } from "../../src/triggers/slack-sender";

const path = "/app_redirect?team=T1&channel=C2&message_ts=1777777777.000001";
const source = `https://slack.com${path}`;
const owner = { orgId: "org_1", ownerId: "person_1" };
const workspace = "https://acme.slack.com/archives/C2/p1777777777000001";

const resolve = (value: string | undefined, permalink: Option.Option<string>) =>
  Effect.runPromise(
    Effect.flatMap(SlackSender, (sender) =>
      slackPermalink(
        { ...sender, permalink: () => Effect.succeed(permalink) },
        owner,
        value
      )
    ).pipe(Effect.provide(SlackSenderOff))
  );

test("Slack link uses only encoded canonical message coordinates", () => {
  expect(slackSource(`${source}&extra=%3E%3C!channel%3E#ignored`)).toEqual({
    channel: "C2",
    messageTs: "1777777777.000001",
    url: source,
  });
});

test.each([
  `https://slack.com.example.test${path}`,
  `http://slack.com${path}`,
  `${source}%7C%3C!channel%3E`,
  "https://slack.com/app_redirect?team=T1&channel=C2",
])("rejects non-message and mrkdwn lookalike links (%#)", (url) => {
  expect(slackSource(url)).toBeUndefined();
});

test("a source message resolves to its workspace permalink so Slack opens it in the app", async () => {
  expect(await resolve(source, Option.some(workspace))).toEqual(
    Option.some(workspace)
  );
  expect(await resolve(source, Option.none())).toEqual(Option.some(source));
  expect(await resolve("https://evil.test", Option.some(workspace))).toEqual(
    Option.none()
  );
});

test("an agent reply's Slack message links become workspace permalinks so they open in the app", async () => {
  const other =
    "https://slack.com/app_redirect?team=T1&amp;channel=C3&amp;message_ts=1777777777.000002";
  const channelOnly =
    "<https://slack.com/app_redirect?team=T1&channel=C2|#ops>";
  const asked: string[] = [];
  const rewritten = await Effect.runPromise(
    withPermalinks(
      `<${source}|Jo's update> and <${source}>\n<${other}|the PR thread> ${channelOnly}`,
      (channel, messageTs) => {
        asked.push(`${channel}:${messageTs}`);
        return Effect.succeed(
          channel === "C2" ? Option.some(workspace) : Option.none()
        );
      }
    )
  );
  expect(rewritten).toBe(
    `<${workspace}|Jo's update> and <${workspace}>\n<${other}|the PR thread> ${channelOnly}`
  );
  expect(asked).toEqual(["C2:1777777777.000001", "C3:1777777777.000002"]);
});
