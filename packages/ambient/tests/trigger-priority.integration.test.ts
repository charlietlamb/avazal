import { expect } from "bun:test";
import { Billing, billingOff } from "@avazal/billing/ports/billing";
import { ANY } from "@avazal/schema/ambient/triggers/selection";
import { whenOf } from "@avazal/schema/ambient/triggers/trigger";
import type { Member } from "@avazal/schema/principal";
import { it } from "@avazal/testing/effect-test";
import { Context, Effect, Layer, Logger } from "effect";
import { TriggerBacklogStoreLive } from "../src/repositories/trigger-backlog";
import {
  TriggerStore,
  TriggerStoreLive,
} from "../src/repositories/trigger-store";
import { AmbientState } from "../src/services/ambient-state";
import { LabelArrivalsLive } from "../src/services/assistant/label-arrivals";
import { AmbientLabels, AmbientLabelsLive } from "../src/services/labels";
import { arrivalWorld, mentionOf } from "./assistant/arrival-world";
import { owedTestLayer } from "./assistant/owed-test-layer";
import { label } from "./label-fixture";

const live = AmbientLabelsLive.pipe(
  Layer.provideMerge(Layer.merge(TriggerStoreLive, TriggerBacklogStoreLive)),
  Layer.provide(Layer.succeed(Billing, billingOff("tests"))),
  Layer.provideMerge(LabelArrivalsLive),
  Layer.provideMerge(owedTestLayer(50, [["AMBIENT_URGENT_LIVE", "true"]]))
);

const urgentRule = (owner: Member) =>
  Effect.flatMap(TriggerStore, (store) =>
    store.insert(
      owner,
      {
        name: "Urgent for me",
        scope: "personal",
        when: whenOf({
          _tag: "Message",
          events: ANY,
          conditions: [
            { fieldId: "priority", op: { _tag: "Is", values: ["urgent"] } },
          ],
        }),
        agent: { _tag: "Avazal" },
        prompt: "Look into it.",
      },
      true
    )
  );

const urgentAsk = (slug: string) =>
  Effect.gen(function* () {
    const w = yield* arrivalWorld(slug, 3);
    yield* w.open("C0ENG", "channel", [0, 1, 2].map(w.external));
    const said = yield* w.say("C0ENG", w.external(0), "prod is down", {
      mentions: [mentionOf(w.external(1))],
    });
    const [, mentioned, bystander] = w.people;
    if (mentioned === undefined || bystander === undefined) {
      return yield* Effect.die("the world has three people");
    }
    const mine = yield* urgentRule(mentioned);
    const theirs = yield* urgentRule(bystander);
    const record = Effect.flatMap(AmbientLabels, (labels) =>
      labels.record({
        organizationId: w.organizationId,
        label: label({
          message: said.ref,
          type: "other",
          policyVersion: 2,
          incidentP: 1,
          asksActionP: 1,
        }),
        threadId: null,
        candidates: { triggers: [mine, theirs], topics: [], prompts: [] },
        facts: {
          events: ["message"],
          mentioned: [],
          where: [{ id: said.ref.conversationId, label: "eng" }],
          from: [],
        },
      })
    );
    return { mine, record };
  });

it.live(live, 120_000)("trigger priority", (it) => {
  it.effect(
    "B4: a priority rule fires on its owner's own verdict, not on anyone else's",
    () =>
      Effect.gen(function* () {
        const { mine, record } = yield* urgentAsk("tp-priority");
        const matched = yield* record;
        expect(matched.map(({ id }) => id)).toEqual([mine.id]);
      })
  );

  it.effect(
    "B4: without AmbientState a priority rule matches nothing and says so at WARN",
    () =>
      Effect.gen(function* () {
        const { record } = yield* urgentAsk("tp-no-state");
        const lines: string[] = [];
        const capture = Logger.map(Logger.logfmtLogger, (line) => {
          lines.push(line);
        });
        const matched = yield* record.pipe(
          Effect.mapInputContext((context: Context.Context<AmbientLabels>) =>
            Context.omit(AmbientState)(context)
          ),
          Effect.provide(Logger.replace(Logger.defaultLogger, capture))
        );
        expect(matched).toEqual([]);
        expect(
          lines.filter(
            (line) =>
              line.includes("level=WARN") &&
              line.includes("AmbientState is not provided")
          )
        ).toHaveLength(1);
      })
  );
});
