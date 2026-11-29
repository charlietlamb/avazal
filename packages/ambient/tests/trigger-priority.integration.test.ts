import { expect } from "bun:test";
import { Billing, billingOff } from "@avazal/billing/ports/billing";
import type { Member } from "@avazal/schema/principal";
import { it } from "@avazal/testing/effect-test";
import { Effect, Layer } from "effect";
import {
  TriggerStore,
  TriggerStoreLive,
} from "../src/repositories/trigger-store";
import { LabelArrivalsLive } from "../src/services/assistant/label-arrivals";
import { AmbientLabels, AmbientLabelsLive } from "../src/services/labels";
import { arrivalWorld, mentionOf } from "./assistant/arrival-world";
import { owedTestLayer } from "./assistant/owed-test-layer";
import { label } from "./label-fixture";

const live = AmbientLabelsLive.pipe(
  Layer.provideMerge(TriggerStoreLive),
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
        when: {
          _tag: "Message",
          conditions: [
            { fieldId: "priority", op: { _tag: "Is", values: ["urgent"] } },
          ],
        },
        agent: { _tag: "Avazal" },
        prompt: "Look into it.",
      },
      true
    )
  );

it.live(live, 120_000)("trigger priority", (it) => {
  it.effect(
    "B4: a priority rule fires on its owner's own verdict, not on anyone else's",
    () =>
      Effect.gen(function* () {
        const w = yield* arrivalWorld("tp-priority", 3);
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
        const facts = {
          where: [{ id: said.ref.conversationId, label: "eng" }],
          from: [],
        };
        const matched = yield* Effect.flatMap(AmbientLabels, (labels) =>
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
            about: [],
            candidates: { triggers: [mine, theirs], topics: [] },
            facts,
          })
        );
        expect(matched.map(({ id }) => id)).toEqual([mine.id]);
      })
  );
});
