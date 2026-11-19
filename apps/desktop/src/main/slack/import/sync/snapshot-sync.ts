import type { SlackConnectionRef } from "@avazal/schema/chat/connections/connection-ref";
import {
  ACCOUNT_MISMATCH,
  type SnapshotOutcome as SharedSnapshotOutcome,
  snapshotSkipped,
} from "@avazal/schema/chat/operations/snapshot-outcome";
import {
  Context,
  type Duration,
  Effect,
  Fiber,
  Layer,
  Option,
  SynchronizedRef,
} from "effect";
import { signedInAs } from "../../session/slack-account";
import type { SlackWebError } from "../../transport/slack-errors";
import { syncErrorReason } from "../../transport/sync-error";
import { SlackWeb } from "../../transport/web-api";
import type { SlackImport } from "../import";
import { ImportApi } from "../import-api";
import type { ImportApiError, ImportRejected } from "../import-api-errors";

type SnapshotEnv = ImportApi | SlackImport;

export interface SnapshotReader<A> {
  readonly every: Duration.Duration;
  readonly name: string;
  readonly push: (
    workspaceId: string,
    memberId: string,
    data: A
  ) => Effect.Effect<unknown, ImportApiError | ImportRejected, SnapshotEnv>;
  readonly read: (teamId: string) => Effect.Effect<A, SlackWebError, SlackWeb>;
}

export type SnapshotOutcome = SharedSnapshotOutcome & { readonly task: string };

export interface SnapshotTask {
  readonly every: Duration.Duration;
  readonly name: string;
  readonly run: (
    connection: SlackConnectionRef
  ) => Effect.Effect<SnapshotOutcome, never, SlackWeb | SnapshotEnv>;
}

export const snapshotTask = <A>(reader: SnapshotReader<A>): SnapshotTask => ({
  name: reader.name,
  every: reader.every,
  run: (connection) => {
    const { teamId } = connection;
    const skipped = (reason: string): SnapshotOutcome => ({
      ...snapshotSkipped(teamId, reason),
      task: reader.name,
    });
    return Effect.gen(function* () {
      if (!(yield* signedInAs(yield* SlackWeb, connection))) {
        return skipped(ACCOUNT_MISMATCH);
      }
      const data = yield* reader.read(teamId);
      yield* reader.push(connection.workspaceId, connection.memberId, data);
      return { teamId, status: "synced", task: reader.name } as const;
    }).pipe(
      Effect.tapError((error) =>
        Effect.logWarning("slack snapshot skipped").pipe(
          Effect.annotateLogs({
            task: reader.name,
            reason: syncErrorReason(error),
          })
        )
      ),
      Effect.catchAll((error) =>
        Effect.succeed(skipped(syncErrorReason(error)))
      ),
      Effect.withSpan(`SlackSnapshotSync.${reader.name}`, {
        attributes: { teamId },
      })
    );
  },
});

export class SlackSnapshotSync extends Context.Tag(
  "@avazal/desktop/SlackSnapshotSync"
)<
  SlackSnapshotSync,
  {
    readonly sync: (task: string) => Effect.Effect<readonly SnapshotOutcome[]>;
    readonly syncNow: Effect.Effect<readonly SnapshotOutcome[]>;
  }
>() {}

const coalesced = <A>(run: Effect.Effect<A>) =>
  Effect.gen(function* () {
    const lock = yield* Effect.makeSemaphore(1);
    const waiting = yield* SynchronizedRef.make(
      Option.none<Fiber.RuntimeFiber<A>>()
    );
    const next = Effect.forkDaemon(
      lock.withPermits(1)(
        Effect.zipRight(SynchronizedRef.set(waiting, Option.none()), run)
      )
    );
    return SynchronizedRef.modifyEffect(waiting, (current) =>
      Option.match(current, {
        onSome: (fiber) => Effect.succeed([fiber, current] as const),
        onNone: () =>
          Effect.map(next, (fiber) => [fiber, Option.some(fiber)] as const),
      })
    ).pipe(Effect.flatMap(Fiber.join));
  });

export const slackSnapshotSyncLayer = (tasks: readonly SnapshotTask[]) =>
  Layer.scoped(
    SlackSnapshotSync,
    Effect.gen(function* () {
      const context = yield* Effect.context<SlackWeb | SnapshotEnv>();
      const api = yield* ImportApi;
      const connections = api.connections.pipe(
        Effect.tapError((error) =>
          Effect.logWarning("Slack connections unavailable", error)
        ),
        Effect.orElseSucceed((): readonly SlackConnectionRef[] => [])
      );
      const runners = yield* Effect.forEach(tasks, (task) =>
        Effect.map(
          coalesced(
            Effect.flatMap(connections, (list) =>
              Effect.forEach(list, task.run)
            ).pipe(Effect.provide(context))
          ),
          (run) => ({ name: task.name, every: task.every, run })
        )
      );
      yield* Effect.forEach(
        runners,
        ({ every, run }) =>
          Effect.forkScoped(
            Effect.forever(
              Effect.zipRight(
                Effect.sleep(every),
                Effect.catchAllDefect(run, (defect) =>
                  Effect.logError("slack snapshot sync died", defect)
                )
              )
            )
          ),
        { discard: true }
      );
      return SlackSnapshotSync.of({
        sync: (task) =>
          Effect.forEach(
            runners.filter((runner) => runner.name === task),
            ({ run }) => run
          ).pipe(
            Effect.map((outcomes) => outcomes.flat()),
            Effect.withSpan("SlackSnapshotSync.sync", { attributes: { task } })
          ),
        syncNow: Effect.forEach(runners, ({ run }) => run, {
          concurrency: "unbounded",
        }).pipe(
          Effect.map((outcomes) => outcomes.flat()),
          Effect.withSpan("SlackSnapshotSync.syncNow")
        ),
      });
    })
  );
