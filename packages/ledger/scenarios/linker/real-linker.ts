import { pathToFileURL } from "node:url";
import { Config, Effect, Layer, Option, Schema } from "effect";
import type { makeJevMeter } from "../jev/meter";
import { scenarioLinkJudgeLayer } from "../jev/link-judge";
import { type LinkerInput, LinkerResult } from "./linker-contract";

const load = (root: string, module: string) =>
  import(pathToFileURL(`${root}/packages/ledger/src/links/${module}.ts`).href);

export const makeRealLinker = (meter: Effect.Effect.Success<ReturnType<typeof makeJevMeter>>) =>
  Effect.gen(function* () {
    const configured = yield* Config.option(Config.string("LEDGER_LINKER_CHECKOUT"));
    if (Option.isNone(configured)) {
      return;
    }
    const root = configured.value;
    const [{ runLinker }, { LinkPolicyDefault }, { FakeJudgeLive }, bindings, { LinkAssertion }] =
      yield* Effect.tryPromise(() =>
        Promise.all(["linker", "policy", "fake-judge", "judge", "link"].map((name) => load(root, name)))
      );
    return (input: LinkerInput): Effect.Effect<typeof LinkerResult.Type, unknown> =>
      Effect.gen(function* () {
        const live = input.mode === "jev";
        const judge = live ? scenarioLinkJudgeLayer(meter, bindings as never) : FakeJudgeLive;
        const execution = runLinker(input.events, {
          ablate: {
            inference: input.mode === "deterministic",
            judge: input.mode === "deterministic" || input.mode === "scoring",
          },
          members: input.members.map((member) => ({ ...member, orgId: input.orgId })),
          context: input.context,
          groupsPerCall: 1,
          concurrency: 1,
        }) as Effect.Effect<unknown, unknown>;
        const result = yield* execution.pipe(Effect.provide(Layer.merge(LinkPolicyDefault, judge) as Layer.Layer<unknown, unknown>));
        const decoded = yield* Schema.decodeUnknown(LinkerResult)(result);
        const isProducerAssertion = Schema.is(LinkAssertion);
        return {
          ...decoded,
          invalidProducerRows: decoded.assertions.filter((assertion) => !isProducerAssertion(assertion)).length,
        };
      });
  });
