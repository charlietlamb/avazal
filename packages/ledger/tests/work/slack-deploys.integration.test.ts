import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import {
  DEPLOY,
  deployBot,
  HUMAN_PROD,
  QUIET,
} from "../sources/slack/deploy-fixtures";
import { nowMillis } from "../support/test-intake";
import {
  chooseChannel,
  deliver,
  drain,
  installWorkspace,
  slackTs,
} from "../support/test-slack";
import { work } from "../support/test-store";
import {
  deployLayer,
  githubOf,
  merged,
  pull,
  settle,
  shaOf,
} from "./deploy-support";
import { attached, idOf } from "./work-support";

const CHANNEL = "CSHIPPED";

const shipped = (org: string) =>
  Effect.gen(function* () {
    const github = yield* githubOf(org);
    yield* github("pull_request", merged(1, shaOf(1)));
    const workspace = yield* installWorkspace(org);
    yield* chooseChannel(workspace, CHANNEL, { name: "shipped" });
    const at = yield* nowMillis;
    const send = (event: object) =>
      deliver(
        workspace,
        { channel: CHANNEL, channel_type: "channel", ...event },
        { nowMillis: at }
      ).pipe(Effect.zipLeft(drain));
    return { at, send };
  });

const deployTypes = (org: string) =>
  Effect.map(work(org, pull(1)), (view) =>
    view.events
      .map((event) => String(event.type))
      .filter((type) => type.startsWith("slack.deployment."))
  );

it.live(deployLayer)("Slack production deploys", (test) => {
  test.effect(
    "a deploy bot's post, progress reply and edit are one deploy on the shipped PR's chain",
    () =>
      Effect.gen(function* () {
        const org = "org_slack_deploy_live";
        const { at, send } = yield* shipped(org);
        const root = slackTs(at, 1);
        yield* send(deployBot(root, DEPLOY.started));
        yield* send(
          deployBot(slackTs(at, 2), DEPLOY.progress, { thread_ts: root })
        );
        yield* settle(org);
        const subject = `slack-deploy:${CHANNEL}:${root}`;
        expect(yield* attached(org, subject)).toEqual([
          { kind: "touches", work_id: idOf(org, pull(1)) },
        ]);
        expect(yield* deployTypes(org)).toEqual(["slack.deployment.started"]);
        yield* send({
          type: "message",
          subtype: "message_changed",
          ts: slackTs(at, 3),
          message: deployBot(root, DEPLOY.edited),
          previous_message: deployBot(root, DEPLOY.started),
        });
        yield* settle(org);
        expect((yield* deployTypes(org)).toSorted()).toEqual([
          "slack.deployment.started",
          "slack.deployment.succeeded",
        ]);
        expect((yield* work(org, pull(1))).board).toBe("shipped");
      })
  );

  test.effect("a failed production deploy marks the chain deploy failed", () =>
    Effect.gen(function* () {
      const org = "org_slack_deploy_failed";
      const { at, send } = yield* shipped(org);
      yield* send(deployBot(slackTs(at, 1), DEPLOY.failed));
      yield* settle(org);
      expect(yield* deployTypes(org)).toEqual(["slack.deployment.failed"]);
      expect((yield* work(org, pull(1))).board).toBe("deploy_failed");
    })
  );

  test.effect(
    "dev2main, merges, staging and people's prod chatter add nothing to the chain",
    () =>
      Effect.gen(function* () {
        const org = "org_slack_deploy_quiet";
        const { at, send } = yield* shipped(org);
        const texts = Object.values(QUIET);
        for (const [index, text] of texts.entries()) {
          yield* send(deployBot(slackTs(at, index + 1), text));
        }
        yield* send({
          type: "message",
          ts: slackTs(at, 10),
          user: "UDAN",
          text: HUMAN_PROD,
        });
        yield* settle(org);
        expect(yield* deployTypes(org)).toEqual([]);
      })
  );
});
