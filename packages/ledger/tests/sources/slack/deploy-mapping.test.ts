import { describe, expect, test } from "bun:test";
import { DateTime, Effect } from "effect";
import { SourceId } from "../../../src/schema/ids";
import { deployOf } from "../../../src/sources/slack/mapping/deploy-mapping";
import { slackAdapter } from "../../../src/sources/slack/mapping/slack-adapter";
import {
  BARE,
  CLEAN,
  DEPLOY,
  deployBot,
  HUMAN_PROD,
  QUIET,
} from "./deploy-fixtures";

const ROOT = "1764000000.000100";
const channel = { id: "CSHIP", name: "shipped", topic: "", teamId: "T1" };

const mapped = (messages: readonly object[]) =>
  Effect.runSync(
    slackAdapter.map(
      {
        body: { kind: "page", channel, messages },
        deliveryId: "dlv_1",
        headers: {},
        receivedAt: DateTime.unsafeMake(0),
        sourceId: SourceId.make("src_slack"),
      },
      { mapping: undefined }
    )
  );

const deploys = (messages: readonly object[]) =>
  mapped(messages)
    .filter(({ event }) => event.type.startsWith("slack.deployment."))
    .map(({ event }) => ({
      type: String(event.type),
      subject: String(event.subject),
      refs: (event.refs ?? []).map(({ to, rel }) => ({
        to: String(to),
        rel: String(rel),
      })),
    }));

const SUBJECT = `slack-deploy:CSHIP:${ROOT}`;
const SHIPS = [{ to: "github:acme/app/pull/1", rel: "ships" }];

describe("Slack production deploys", () => {
  test("a deploy bot's root, outcome reply and failure each state one fact on the root's subject", () => {
    expect(
      deploys([
        deployBot(ROOT, DEPLOY.started),
        deployBot("1764000001.000100", DEPLOY.progress, { thread_ts: ROOT }),
        deployBot("1764000002.000100", DEPLOY.replied, { thread_ts: ROOT }),
        deployBot("1764000003.000100", DEPLOY.failed, { thread_ts: ROOT }),
      ])
    ).toEqual([
      { type: "slack.deployment.started", subject: SUBJECT, refs: SHIPS },
      { type: "slack.deployment.succeeded", subject: SUBJECT, refs: [] },
      { type: "slack.deployment.failed", subject: SUBJECT, refs: SHIPS },
    ]);
  });

  test("the message itself is still captured beside the fact", () => {
    expect(
      mapped([deployBot(ROOT, DEPLOY.started)]).map(({ event }) =>
        String(event.type)
      )
    ).toEqual(["slack.message.posted", "slack.deployment.started"]);
  });

  test("dev2main, merges, staging, promotions from staging, questions, PR titles and alerts stay quiet", () => {
    expect(
      deploys(Object.values(QUIET).map((text) => deployBot(ROOT, text)))
    ).toEqual([]);
  });

  test("error and rollback words in a clean result do not make it a failure", () => {
    expect(deploys([deployBot(ROOT, CLEAN)])).toEqual([
      { type: "slack.deployment.succeeded", subject: SUBJECT, refs: SHIPS },
    ]);
  });

  test("an edit that keeps the same outcome states nothing new", () => {
    const edit = (text: string) =>
      deployOf(
        channel,
        deployBot(ROOT, text),
        { event: { data: { editedTs: "1764000009.000100", provenance: {} } } },
        deployBot(ROOT, DEPLOY.started)
      ).map(({ event }) => event.type);
    expect(edit(`${DEPLOY.started} (retrying)`)).toEqual([]);
    expect(edit(DEPLOY.edited)).toEqual(["slack.deployment.succeeded"]);
  });

  test("a person saying they are deploying to prod is not a deploy fact", () => {
    expect(
      deploys([{ type: "message", ts: ROOT, user: "UDAN", text: HUMAN_PROD }])
    ).toEqual([]);
  });

  test("a bare #N with no link states the deploy but ships nothing", () => {
    expect(deploys([deployBot(ROOT, BARE)])).toEqual([
      { type: "slack.deployment.started", subject: SUBJECT, refs: [] },
    ]);
  });

  test("an app posting as its bot user counts, without the bot_message subtype", () => {
    expect(
      deploys([
        {
          type: "message",
          ts: ROOT,
          user: "UBOT",
          app_id: "A1",
          text: DEPLOY.edited,
        },
      ])
    ).toEqual([
      { type: "slack.deployment.succeeded", subject: SUBJECT, refs: SHIPS },
    ]);
  });
});
