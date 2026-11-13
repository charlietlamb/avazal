import { DatabaseConfig } from "@avazal/db/config";
import { listenChannels } from "@avazal/db/listen";
import type { Envelope } from "@avazal/schema/agents/runs/events";
import {
  Context,
  Effect,
  Layer,
  Option,
  PubSub,
  Ref,
  Runtime,
  Schema,
  type Scope,
  Stream,
} from "effect";
import { AGENT_RUNS_CHANNEL, RunStore } from "../repositories/run-store";

const Notice = Schema.Struct({
  organizationId: Schema.String,
  runId: Schema.String,
  seq: Schema.Number,
});
type Notice = typeof Notice.Type;

const decodeNotice = Schema.decodeUnknownOption(Schema.parseJson(Notice));

const RESYNC = { _tag: "Resync" } as const;
type Signal = Notice | typeof RESYNC;

const BUFFER = 1024;

export interface RunFeedShape {
  readonly follow: (
    organizationId: string,
    runId: string,
    after: number
  ) => Effect.Effect<Stream.Stream<Envelope>, never, Scope.Scope>;
}

export class RunFeed extends Context.Tag("@avazal/agents/RunFeed")<
  RunFeed,
  RunFeedShape
>() {}

export const RunFeedLive = Layer.scoped(
  RunFeed,
  Effect.gen(function* () {
    const config = yield* DatabaseConfig;
    const store = yield* RunStore;
    const hub = yield* PubSub.sliding<Signal>(BUFFER);
    const runtime = yield* Effect.runtime<never>();

    yield* listenChannels({
      url: config.url,
      channels: [AGENT_RUNS_CHANNEL],
      label: "agent runs",
      onNotification: (_channel, payload) =>
        Option.match(decodeNotice(payload), {
          onNone: () => undefined,
          onSome: (notice) =>
            Runtime.runFork(runtime)(PubSub.publish(hub, notice)),
        }),
      onReconnect: PubSub.publish(hub, RESYNC),
    });

    const follow = Effect.fn("RunFeed.follow")(function* (
      organizationId: string,
      runId: string,
      after: number
    ) {
      const queue = yield* PubSub.subscribe(hub);
      const sent = yield* Ref.make(after);
      const catchUp = Effect.flatMap(Ref.get(sent), (from) =>
        store.events(organizationId, runId, from).pipe(
          Effect.tap((envelopes) =>
            Option.match(Option.fromNullable(envelopes.at(-1)), {
              onNone: () => Effect.void,
              onSome: ({ seq }) => Ref.set(sent, seq),
            })
          )
        )
      );
      const relevant = (signal: Signal) =>
        "_tag" in signal ||
        (signal.organizationId === organizationId && signal.runId === runId);
      return Stream.concat(
        Stream.fromIterableEffect(catchUp),
        Stream.fromQueue(queue).pipe(
          Stream.filter(relevant),
          Stream.mapEffect(() => catchUp),
          Stream.flattenIterables
        )
      );
    });

    return RunFeed.of({ follow });
  })
);
