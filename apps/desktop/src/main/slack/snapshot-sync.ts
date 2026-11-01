import {
  Context,
  type Duration,
  Effect,
  Fiber,
  Layer,
  Option,
  SynchronizedRef,
} from "effect";
import type { SlackConnection } from "./api";
import {
  ImportApi,
  type ImportApiFailed,
  type ImportRejected,
} from "./import-api";
import { SlackWeb, type SlackWebError } from "./web-api";

export interface SnapshotReader<A> {
  readonly every: Duration.Duration;
  readonly name: string;
  readonly push: (
    workspaceId: string,
    memberId: string,
    data: A
  ) => Effect.Effect<unknown, ImportApiFailed | ImportRejected, ImportApi>;
  readonly read: (teamId: string) => Effect.Effect<A, SlackWebError, SlackWeb>;
}

export type SnapshotOutcome =
  | {
      readonly teamId: string;
      readonly task: string;
      readonly status: "synced";
    }
  | {
      readonly teamId: string;
      readonly task: string;
      readonly status: "skipped";
      readonly reason: string;
    };

export interface SnapshotTask {
  readonly every: Duration.Duration;
  readonly name: string;
  readonly run: (
    connection: SlackConnection
  ) => Effect.Effect<SnapshotOutcome, never, SlackWeb | ImportApi>;
}

export const skipReason = (
  error: SlackWebError | ImportApiFailed | ImportRejected
) => {
  switch (error._tag) {
    case "SlackSignedOut":
      return "signed_out";
    case "SlackAuthExpired":
      return "auth";
    case "SlackRateLimited":
      return "ratelimited";
    case "ImportApiFailed":
      return `api_${error.status}`;
    case "ImportRejected":
      return "rejected";
    default:
      return error.error;
  }
};

export const snapshotTask = <A>(reader: SnapshotReader<A>): SnapshotTask => ({
  name: reader.name,
  every: reader.every,
  run: (connection) => {
    const outcome = { teamId: connection.teamId, task: reader.name };
    return Effect.gen(function* () {
      const web = yield* SlackWeb;
      const who = yield* web.identity(connection.teamId);
      if (who.memberId !== connection.memberId) {
        return {
          ...outcome,
          status: "skipped",
          reason: "account_mismatch",
        } as const;
      }
      const data = yield* reader.read(connection.teamId);
      yield* reader.push(connection.workspaceId, who.memberId, data);
      return { ...outcome, status: "synced" } as const;
    }).pipe(
      Effect.catchAll((error) =>
        Effect.succeed({
          ...outcome,
          status: "skipped",
          reason: skipReason(error),
        } as const)
      ),
      Effect.withSpan(`SlackSnapshotSync.${reader.name}`, {
        attributes: { teamId: connection.teamId },
      })
    );
  },
});

export class SlackSnapshotSync extends Context.Tag(
  "@avazal/desktop/SlackSnapshotSync"
)<
  SlackSnapshotSync,
  { readonly syncNow: Effect.Effect<readonly SnapshotOutcome[]> }
>() {}

const coalesced = <A>(run: Effect.Effect<A>) =>
  Effect.map(
    SynchronizedRef.make(Option.none<Fiber.RuntimeFiber<A>>()),
    (inflight) =>
      SynchronizedRef.modifyEffect(inflight, (current) =>
        Option.match(current, {
          onSome: (fiber) => Effect.succeed([fiber, current] as const),
          onNone: () =>
            Effect.map(
              Effect.forkDaemon(
                Effect.ensuring(
                  run,
                  SynchronizedRef.set(inflight, Option.none())
                )
              ),
              (fiber) => [fiber, Option.some(fiber)] as const
            ),
        })
      ).pipe(Effect.flatMap(Fiber.join))
  );

export const slackSnapshotSyncLayer = (tasks: readonly SnapshotTask[]) =>
  Layer.scoped(
    SlackSnapshotSync,
    Effect.gen(function* () {
      const context = yield* Effect.context<SlackWeb | ImportApi>();
      const api = yield* ImportApi;
      const connections = api.connections.pipe(
        Effect.tapError((error) =>
          Effect.logWarning("Slack connections unavailable", error)
        ),
        Effect.orElseSucceed((): readonly SlackConnection[] => [])
      );
      const runners = yield* Effect.forEach(tasks, (task) =>
        Effect.map(
          coalesced(
            Effect.flatMap(connections, (list) =>
              Effect.forEach(list, task.run)
            ).pipe(Effect.provide(context))
          ),
          (run) => ({ every: task.every, run })
        )
      );
      yield* Effect.forEach(
        runners,
        ({ every, run }) =>
          Effect.forkScoped(
            Effect.forever(Effect.zipRight(Effect.sleep(every), run))
          ),
        { discard: true }
      );
      return SlackSnapshotSync.of({
        syncNow: Effect.forEach(runners, ({ run }) => run, {
          concurrency: "unbounded",
        }).pipe(
          Effect.map((outcomes) => outcomes.flat()),
          Effect.withSpan("SlackSnapshotSync.syncNow")
        ),
      });
    })
  );
