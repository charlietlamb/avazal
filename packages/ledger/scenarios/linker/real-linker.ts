import { pathToFileURL } from "node:url";
import { Config, Effect, Layer, Option, Schema } from "effect";
import { scenarioLinkJudgeLayer } from "../jev/link-judge";
import type { makeJevMeter } from "../jev/meter";
import { type LinkerInput, LinkerResult } from "./linker-contract";

const ProducerAssertions = Schema.Struct({
  assertions: Schema.Array(Schema.Unknown),
});
const gitRevision = /^[0-9a-f]{40}$/u;
const load = (root: string, module: string) =>
  import(pathToFileURL(`${root}/packages/ledger/src/links/${module}.ts`).href);

export const makeRealLinker = (
  meter: Effect.Effect.Success<ReturnType<typeof makeJevMeter>>
) =>
  Effect.gen(function* () {
    const configured = yield* Config.option(
      Config.string("LEDGER_LINKER_CHECKOUT")
    );
    if (Option.isNone(configured)) {
      return;
    }
    const root = configured.value;
    const revision = yield* Config.string("LEDGER_LINKER_REVISION").pipe(
      Config.validate({
        message: "Expected a full Git revision",
        validation: (value) => gitRevision.test(value),
      })
    );
    const head = Bun.spawnSync(["git", "-C", root, "rev-parse", "HEAD"], {
      stderr: "ignore",
    });
    const changes = Bun.spawnSync(
      [
        "git",
        "-C",
        root,
        "status",
        "--porcelain",
        "--",
        "packages/ledger/src/links",
      ],
      { stderr: "ignore" }
    );
    if (
      head.exitCode !== 0 ||
      head.stdout.toString().trim() !== revision ||
      changes.exitCode !== 0 ||
      changes.stdout.toString().trim() !== ""
    ) {
      return yield* Effect.fail(
        new Error("Linker checkout does not match the pinned clean revision")
      );
    }
    const [
      { runLinker },
      { LinkPolicyDefault },
      { FakeJudgeLive },
      bindings,
      { LinkAssertion },
    ] = yield* Effect.tryPromise(() =>
      Promise.all(
        ["linker", "policy", "fake-judge", "judge", "link"].map((name) =>
          load(root, name)
        )
      )
    );
    const run = (
      input: LinkerInput
    ): Effect.Effect<typeof LinkerResult.Type, unknown> =>
      Effect.gen(function* () {
        const live = input.mode === "jev";
        const judge = live
          ? scenarioLinkJudgeLayer(meter, bindings as never, input.orgId)
          : FakeJudgeLive;
        const execution = runLinker(input.events, {
          ablate: {
            inference: input.mode === "deterministic",
            judge: input.mode === "deterministic" || input.mode === "scoring",
          },
          members: input.members.map((member) => ({
            ...member,
            orgId: input.orgId,
          })),
          context: input.context,
          groupsPerCall: 1,
          concurrency: 1,
        }) as Effect.Effect<unknown, unknown>;
        const result = yield* execution.pipe(
          Effect.provide(
            Layer.merge(LinkPolicyDefault, judge) as Layer.Layer<
              unknown,
              unknown
            >
          )
        );
        const decoded = yield* Schema.decodeUnknown(LinkerResult)(result);
        const producer =
          yield* Schema.decodeUnknown(ProducerAssertions)(result);
        const isProducerAssertion = Schema.is(LinkAssertion);
        return {
          ...decoded,
          invalidProducerRows: producer.assertions.filter(
            (assertion) => !isProducerAssertion(assertion)
          ).length,
        };
      });
    return { run, revision };
  });
