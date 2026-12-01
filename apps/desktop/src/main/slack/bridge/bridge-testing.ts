import type { SlackFailure } from "@avazal/schema/desktop/slack/slack-failure";
import {
  resultOf,
  SlackRequest,
} from "@avazal/schema/desktop/slack/slack-request";
import {
  Cause,
  Duration,
  Effect,
  Exit,
  Layer,
  Logger,
  LogLevel,
  Option,
  Schema,
  TestClock,
  TestContext,
} from "effect";
import type { ImportApi } from "../import/import-api";
import { SlackSnapshotSync } from "../import/sync/snapshot-sync";
import { slackPacerLayer } from "../transport/pacer";
import type { SlackTransport } from "../transport/slack-transport";
import { SlackWebLive } from "../transport/web-api";
import { SlackBridge, SlackBridgeLive } from "./slack-bridge";

export type SlackRequestInput = typeof SlackRequest.Encoded;

type BridgeOutcome =
  | { readonly _tag: "Done"; readonly value?: unknown }
  | {
      readonly _tag: "NotDone" | "Unknown";
      readonly reason: string;
      readonly method?: string;
    };

const outcomeOf = (exit: Exit.Exit<unknown, SlackFailure>): BridgeOutcome =>
  Exit.match(exit, {
    onSuccess: (value) => ({ _tag: "Done", value }),
    onFailure: (cause) => {
      const failure = Option.getOrThrowWith(Cause.failureOption(cause), () =>
        Cause.squash(cause)
      );
      return {
        _tag: failure._tag === "SlackNotDone" ? "NotDone" : "Unknown",
        reason: failure.reason,
        ...(failure.method === undefined ? {} : { method: failure.method }),
      };
    },
  });

export const testWeb = (transport: Layer.Layer<SlackTransport>) =>
  SlackWebLive.pipe(
    Layer.provide(transport),
    Layer.provide(
      slackPacerLayer({ interval: Duration.zero, jitter: Duration.zero })
    )
  );

const noSnapshots = Layer.succeed(
  SlackSnapshotSync,
  SlackSnapshotSync.of({
    sync: () => Effect.succeed([]),
    syncNow: Effect.succeed([]),
  })
);

export const bridgeLayer = (layers: {
  readonly transport: Layer.Layer<SlackTransport>;
  readonly server: Layer.Layer<ImportApi>;
  readonly snapshots?: Layer.Layer<SlackSnapshotSync>;
}) =>
  SlackBridgeLive.pipe(
    Layer.provide(testWeb(layers.transport)),
    Layer.provide(layers.server),
    Layer.provide(layers.snapshots ?? noSnapshots)
  );

export const runWithTestClock = <A, E, R>(
  program: Effect.Effect<A, E, R>,
  layer: Layer.Layer<R, unknown>
) =>
  Effect.runPromise(
    Effect.fork(program).pipe(
      Effect.tap(() => TestClock.adjust(Duration.minutes(1))),
      Effect.flatMap((fiber) => fiber.await),
      Effect.flatten,
      Effect.provide(layer),
      Effect.provide(TestContext.TestContext),
      Logger.withMinimumLogLevel(LogLevel.Error)
    )
  );

/* Goes through the same encode, serve and decode round trip as the IPC call. */
export const askBridge = (input: SlackRequestInput) => {
  const request = Schema.decodeUnknownSync(SlackRequest)(input);
  return Effect.flatMap(SlackBridge, (bridge) => bridge.serve(request)).pipe(
    Effect.flatMap((answer) =>
      Schema.deserializeExit(resultOf(request), answer)
    ),
    Effect.orDie,
    Effect.map(outcomeOf)
  );
};
