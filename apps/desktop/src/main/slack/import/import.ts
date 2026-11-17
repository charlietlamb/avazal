import type { SlackConnectionRef } from "@avazal/schema/chat/connections/connection-ref";
import { ExternalId } from "@avazal/schema/chat/ids";
import type { FollowedThreadKey } from "@avazal/schema/chat/sidebar/followed-threads";
import type {
  SlackHistoryRequest,
  SlackThreadRequest,
} from "@avazal/schema/desktop/desktop";
import {
  Context,
  type Data,
  Deferred,
  Duration,
  Effect,
  Layer,
  Option,
  Schedule,
  Schema,
  type Stream,
} from "effect";
import { SlackPriority } from "../transport/pacer";
import {
  apiSignedOut,
  type ImportStatus,
  type SyncError,
  syncErrorReason,
  syncErrorStatus,
} from "../transport/sync-error";
import { SlackWeb } from "../transport/web-api";
import { ImportApi } from "./import-api";
import { makeImportFill } from "./import-fill";
import { makeWorkspaceLoader } from "./import-load";
import { makeImportQueue } from "./import-queue";
import { makeImportState } from "./import-state";
import { FOCUS, HOT, type ImportJob, ImportTask } from "./import-task";

const LANES = { urgent: 3, background: 2 };
const REFRESH_EVERY = Duration.minutes(5);
const FOCUS_TIMEOUT = Duration.minutes(2);
const BACKGROUND_PRIORITY = 10;

export type ImportFocus = Data.TaggedEnum<{
  History: SlackHistoryRequest;
  Thread: SlackThreadRequest;
}>;

const priorityOf = (job: ImportJob) =>
  job.background ? BACKGROUND_PRIORITY + job.rank : job.rank;

const decodeConversationId = Schema.decode(ExternalId);

export class SlackImport extends Context.Tag("@avazal/desktop/SlackImport")<
  SlackImport,
  {
    readonly focus: (request: ImportFocus) => Effect.Effect<void>;
    readonly idle: Effect.Effect<void>;
    readonly refresh: (force: boolean) => Effect.Effect<void>;
    readonly threads: (
      workspaceId: string,
      threads: readonly FollowedThreadKey[]
    ) => Effect.Effect<void>;
    readonly statuses: Stream.Stream<ReadonlyMap<string, ImportStatus>>;
  }
>() {}

export const SlackImportLive = Layer.scoped(
  SlackImport,
  Effect.gen(function* () {
    const web = yield* SlackWeb;
    const api = yield* ImportApi;
    const state = yield* makeImportState;
    const queue = yield* makeImportQueue(LANES);
    const fill = makeImportFill({ api, offer: queue.offer, state, web });
    const load = makeWorkspaceLoader({ api, offer: queue.offer, state, web });
    const gate = yield* Effect.makeSemaphore(1);

    const recover =
      (workspaceId: string, message: string) => (error: SyncError) => {
        const warn = Effect.logWarning(message).pipe(
          Effect.annotateLogs({ reason: syncErrorReason(error) })
        );
        if (apiSignedOut(error)) {
          return Effect.zipRight(warn, state.forget(workspaceId));
        }
        return Option.match(syncErrorStatus(error), {
          onSome: (next) => state.drop(workspaceId, next),
          onNone: () => warn,
        });
      };

    const fillCurrent = (job: ImportJob) =>
      Effect.gen(function* () {
        const { workspaceId, conversationId } = job.task;
        const workspace = yield* state.workspace(workspaceId);
        const channel = Option.flatMap(workspace, (found) =>
          Option.fromNullable(found.channels.get(conversationId))
        );
        if (Option.isSome(workspace) && Option.isSome(channel)) {
          yield* fill(workspace.value, job, channel.value);
        }
      });

    const execute = (job: ImportJob) =>
      Effect.flatMap(
        state.lock(job.task.workspaceId, job.task.conversationId),
        (lock) => lock.withPermits(1)(fillCurrent(job))
      );

    const runJob = (job: ImportJob) =>
      execute(job).pipe(
        Effect.provideService(SlackPriority, priorityOf(job)),
        Effect.catchAll(
          recover(job.task.workspaceId, "slack import task skipped")
        ),
        Effect.ensuring(
          Option.match(job.done, {
            onNone: () => Effect.void,
            onSome: (done) => Deferred.succeed(done, undefined),
          })
        ),
        Effect.annotateLogs({
          work: job.task._tag,
          conversationId: job.task.conversationId,
        }),
        Effect.withSpan("SlackImport.task", {
          attributes: { work: job.task._tag },
        })
      );

    const loadWorkspace = (connection: SlackConnectionRef) =>
      load(connection).pipe(
        Effect.catchAll(
          recover(connection.workspaceId, "slack import refresh skipped")
        ),
        Effect.annotateLogs({
          teamId: connection.teamId,
          workspaceId: connection.workspaceId,
        }),
        Effect.withSpan("SlackImport.loadWorkspace")
      );

    const refreshAll = (force: boolean) =>
      Effect.gen(function* () {
        const connections = yield* api.connections;
        const known = yield* state.currentStatuses;
        yield* Effect.forEach(
          connections.filter(
            (connection) =>
              force || known.get(connection.workspaceId) !== "signed_out"
          ),
          loadWorkspace,
          { discard: true }
        );
      }).pipe(
        Effect.catchAll((error) =>
          Effect.logWarning("slack import unavailable").pipe(
            Effect.annotateLogs({ reason: syncErrorReason(error) })
          )
        ),
        queue.track,
        Effect.withSpan("SlackImport.refresh")
      );

    const refresh = (force: boolean) => gate.withPermits(1)(refreshAll(force));

    const focusOn = (request: ImportFocus, conversationId: ExternalId) =>
      Effect.gen(function* () {
        const { workspaceId } = request;
        if (Option.isNone(yield* state.workspace(workspaceId))) {
          yield* refresh(false);
        }
        const done = yield* Deferred.make<void>();
        yield* queue.offer({
          task:
            request._tag === "Thread"
              ? ImportTask.Thread({
                  workspaceId,
                  conversationId,
                  rootId: request.rootId,
                  cursor: Option.none(),
                })
              : ImportTask.History({ workspaceId, conversationId }),
          rank: FOCUS,
          background: false,
          done,
        });
        yield* Deferred.await(done).pipe(
          Effect.timeout(FOCUS_TIMEOUT),
          Effect.ignore
        );
      });

    const focus = (request: ImportFocus) =>
      decodeConversationId(request.conversationId).pipe(
        Effect.flatMap((conversationId) => focusOn(request, conversationId)),
        Effect.catchTag("ParseError", () =>
          Effect.logWarning("slack import focus without a conversation")
        ),
        Effect.withSpan("SlackImport.focus", {
          attributes: { kind: request._tag },
        })
      );

    const threads = (
      workspaceId: string,
      followed: readonly FollowedThreadKey[]
    ) =>
      Effect.forEach(
        followed,
        ({ conversationId, rootId }) =>
          queue.offer({
            task: ImportTask.Thread({
              workspaceId,
              conversationId,
              rootId,
              cursor: Option.none(),
            }),
            rank: HOT,
            background: true,
          }),
        { discard: true }
      ).pipe(Effect.withSpan("SlackImport.threads"));

    yield* queue.start(runJob);
    yield* Effect.forkScoped(
      gate
        .withPermitsIfAvailable(1)(
          Effect.catchAllDefect(refreshAll(false), (defect) =>
            Effect.logError("slack import refresh died", defect)
          )
        )
        .pipe(
          Effect.repeat(Schedule.spaced(REFRESH_EVERY)),
          Effect.delay(REFRESH_EVERY)
        )
    );

    return SlackImport.of({
      focus,
      idle: queue.idle,
      refresh,
      threads,
      statuses: state.statuses,
    });
  })
);
