import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import { catalogue } from "../catalogue/catalogue";
import { actorOf } from "../harness/actors";
import { play } from "../harness/play";
import { chainOf, eventsOf, failedDeliveries, itemsOf } from "../harness/reads";
import { scenarioLayer } from "../harness/scenario-layer";
import { syntheticOrg } from "../harness/synthetic-org";
import { globex } from "../stories/globex";

const DEPLOYMENT = /^github:avazal\/core\/deployments\//;
const COMMIT = /^github:avazal\/core\/commit\/[0-9a-f]{40}$/;

it.live(scenarioLayer)("synthetic org", (test) => {
  test.effect(
    "the Globex story lands through the real adapters as its people",
    () =>
      Effect.gen(function* () {
        const org = yield* syntheticOrg("dataset");
        const story = yield* globex(org);
        yield* org.transport.settle;
        expect(yield* failedDeliveries(org)).toEqual([]);
        expect(yield* eventsOf(org)).toEqual([
          {
            type: "slack.message.posted",
            sourceKind: "slack",
            subject: story.ask.subject,
            actor: actorOf(org, "maya", "slack"),
          },
          {
            type: "linear.issue.created",
            sourceKind: "linear_app",
            subject: "linear:ENG-409",
            actor: actorOf(org, "dan", "linear"),
          },
          {
            type: "slack.message.posted",
            sourceKind: "slack",
            subject: story.answer.subject,
            actor: actorOf(org, "charlie", "slack"),
          },
          {
            type: "linear.comment.created",
            sourceKind: "linear_app",
            subject: "linear:ENG-409",
            actor: actorOf(org, "dan", "linear"),
          },
          {
            type: "github.pull_request.opened",
            sourceKind: "github",
            subject: "github:avazal/core/pull/1187",
            actor: actorOf(org, "dan", "github"),
          },
          {
            type: "github.pull_request.review_requested",
            sourceKind: "github",
            subject: "github:avazal/core/pull/1187",
            actor: actorOf(org, "dan", "github"),
          },
          {
            type: "github.review.approved",
            sourceKind: "github",
            subject: "github:avazal/core/pull/1187",
            actor: actorOf(org, "charlie", "github"),
          },
          {
            type: "github.pull_request.merged",
            sourceKind: "github",
            subject: "github:avazal/core/pull/1187",
            actor: actorOf(org, "dan", "github"),
          },
          {
            type: "linear.issue.moved",
            sourceKind: "linear_app",
            subject: "linear:ENG-409",
            actor: actorOf(org, "dan", "linear"),
          },
          {
            type: "github.deployment.success",
            sourceKind: "github",
            subject: expect.stringMatching(DEPLOYMENT),
            actor: "github:bot:vercel[bot]",
          },
        ]);
      })
  );

  test.effect(
    "the Slack thread, ENG-409 and #1187 join one chain through judged links",
    () =>
      Effect.gen(function* () {
        const org = yield* syntheticOrg("chain");
        const story = yield* globex(org);
        yield* org.transport.settle;
        expect(yield* chainOf(org, "linear:ENG-409")).toEqual([
          expect.stringMatching(COMMIT),
          expect.stringMatching(COMMIT),
          expect.stringMatching(DEPLOYMENT),
          "github:avazal/core/pull/1187",
          "linear:ENG-409",
          story.ask.subject,
        ]);
      })
  );

  test.effect(
    "the chain merge scenario folds ENG-421 and #1201 into ENG-409",
    () =>
      Effect.gen(function* () {
        const merge = catalogue.find(({ name }) =>
          name.startsWith("chain merge")
        );
        if (merge === undefined) {
          return yield* Effect.die("the chain merge scenario is missing");
        }
        const { org } = yield* play(merge, "merge");
        expect(yield* itemsOf(org)).toEqual([
          { anchor: "github:avazal/core/pull/1201", state: "merged" },
          { anchor: "linear:ENG-409", state: "open" },
          { anchor: "linear:ENG-421", state: "merged" },
        ]);
      })
  );
});
