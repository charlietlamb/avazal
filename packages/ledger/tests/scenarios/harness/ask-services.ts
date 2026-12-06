import { askAnswers } from "@avazal/asks/ask-answers-fake";
import { makeJevMemory } from "@avazal/jev/jev-memory";
import { ConfigProvider, Effect, Layer } from "effect";
import { AskDeriver } from "../../../src/asks/ask-deriver";
import { AskJudge } from "../../../src/asks/ask-judge";
import { AskDeriverLive } from "../../../src/asks/store/ask-deriver-live";
import { AskJudgeLive } from "../../../src/asks/store/ask-judge-live";
import { InboxStoreLive } from "../../../src/inbox/store/inbox-store-live";
import { IntakeLimitsLive } from "../../../src/intake/intake-limits";
import { OrganizationId } from "../../../src/schema/ids";
import { JevMeterLive } from "../../../src/store/usage/jev-meter-live";

const jev = makeJevMemory(askAnswers);

const judging = (on: boolean) =>
  Layer.setConfigProvider(
    ConfigProvider.fromMap(
      new Map(on ? [["TYPESAFE_API_KEY", "jev-memory"]] : [])
    )
  );

export const askServices = (judge: boolean) =>
  Layer.mergeAll(
    AskDeriverLive.pipe(Layer.provide(judging(judge))),
    AskJudgeLive.pipe(
      Layer.provide(Layer.mergeAll(jev.layer, JevMeterLive, IntakeLimitsLive))
    ),
    InboxStoreLive
  );

export const settleAsks = (orgId: string) =>
  Effect.gen(function* () {
    const deriver = yield* AskDeriver;
    const judge = yield* AskJudge;
    const org = OrganizationId.make(orgId);
    const round: Effect.Effect<void, unknown> = Effect.zipRight(
      deriver.derive(org),
      Effect.flatMap(judge.runOnce, (judged) =>
        judged === 0 ? Effect.void : round
      )
    );
    yield* round;
    yield* deriver.derive(org);
  });
