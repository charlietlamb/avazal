import { ExternalId } from "@avazal/schema/chat-ids";
import type {
  ImportBackfill,
  ImportPlanConversation,
  MessageImportBatch,
} from "@avazal/schema/chat-message-import";
import {
  Context,
  Deferred,
  Duration,
  Effect,
  Layer,
  Option,
  Order,
  Ref,
  Schedule,
  STM,
  type Stream,
  SubscriptionRef,
  TPriorityQueue,
  TQueue,
  TRef,
} from "effect";
import type { SlackConnection } from "./api";
import {
  ImportApi,
  type ImportApiFailed,
  type ImportRejected,
  UNAUTHORIZED_STATUS,
} from "./import-api";
import { hasNewer, importOrder } from "./import-order";
import { SlackPriority } from "./pacer";
import { type HistoryPage, SlackWeb, type SlackWebError } from "./web-api";

const HOT_PAGE = 100;
const WARM_PAGE = 200;
const REPLIES_PAGE = 200;
const URGENT_LANES = 3;
const BACKGROUND_LANES = 2;
const REFRESH_EVERY = Duration.minutes(5);
const FOCUS_TIMEOUT = Duration.minutes(2);
const MAX_TASK_PAGES = 50;
const BACKGROUND_PRIORITY = 10;

const FOCUS = 0;
const HOT = 1;
const FORWARD = 2;

export type ImportFocus =
  | {
      readonly _tag: "History";
      readonly conversationId: string;
      readonly workspaceId: string;
    }
  | {
      readonly _tag: "Thread";
      readonly conversationId: string;
      readonly rootId: string;
      readonly workspaceId: string;
    };

export type ImportStatus = "ok" | "signed_out" | "account_mismatch";

type Work = "history" | "forward" | "thread";

interface Task {
  readonly background: boolean;
  readonly conversationId: ExternalId;
  readonly cursor: string | null;
  readonly done: Option.Option<Deferred.Deferred<void>>;
  readonly rank: number;
  readonly rootId: string | null;
  readonly seq: number;
  readonly work: Work;
  readonly workspaceId: string;
}

type TaskInput = Omit<Task, "seq" | "done" | "cursor"> & {
  readonly cursor?: string | null;
  readonly done?: Deferred.Deferred<void>;
};

interface ForwardProgress {
  readonly cursor: string;
  readonly newest: string | null;
  readonly oldest: string | null;
}

interface Channel {
  readonly backfill: ImportBackfill;
  readonly before: string | null;
  readonly forward: ForwardProgress | null;
  readonly latest: string | null;
}

interface Workspace {
  readonly channels: ReadonlyMap<string, Channel>;
  readonly connection: SlackConnection;
  readonly memberId: ExternalId;
}

type TaskError = SlackWebError | ImportApiFailed | ImportRejected;

const taskOrder = Order.combine(
  Order.mapInput(Order.number, (task: Task) => task.rank),
  Order.mapInput(Order.number, (task: Task) => task.seq)
);

const fatalStatus = (error: TaskError): Option.Option<ImportStatus> =>
  error._tag === "SlackSignedOut" || error._tag === "SlackAuthExpired"
    ? Option.some("signed_out")
    : Option.none();

const tsOf = (message: unknown) => {
  const ts = (message as { readonly ts?: unknown }).ts;
  return typeof ts === "string" ? ts : null;
};

const newestTs = (messages: readonly unknown[], fallback: string | null) =>
  messages.reduce<string | null>((newest, message) => {
    const ts = tsOf(message);
    return ts !== null && (newest === null || Number(ts) > Number(newest))
      ? ts
      : newest;
  }, fallback);

const channelOf = (
  conversation: ImportPlanConversation,
  forward: ForwardProgress | null
): Channel => ({
  backfill: conversation.backfill,
  before: conversation.before,
  forward,
  latest: conversation.latest,
});

const keyOf = (
  task: Pick<Task, "work" | "workspaceId" | "conversationId" | "rootId">
) =>
  `${task.work}:${task.workspaceId}:${task.conversationId}:${task.rootId ?? ""}`;

const claims = (task: Pick<Task, "rank">) => task.rank !== FOCUS;

const priorityOf = (task: Task) =>
  task.background ? BACKGROUND_PRIORITY + task.rank : task.rank;

export class SlackImport extends Context.Tag("@avazal/desktop/SlackImport")<
  SlackImport,
  {
    readonly focus: (request: ImportFocus) => Effect.Effect<void>;
    readonly idle: Effect.Effect<void>;
    readonly refresh: (force: boolean) => Effect.Effect<void>;
    readonly statuses: Stream.Stream<ReadonlyMap<string, ImportStatus>>;
  }
>() {}

export const SlackImportLive = Layer.scoped(
  SlackImport,
  Effect.gen(function* () {
    const web = yield* SlackWeb;
    const api = yield* ImportApi;
    const urgent = yield* STM.commit(TPriorityQueue.empty<Task>(taskOrder));
    const background = yield* STM.commit(TQueue.unbounded<Task>());
    const busy = yield* STM.commit(TRef.make(0));
    const seq = yield* Ref.make(0);
    const queued = yield* Ref.make<ReadonlySet<string>>(new Set());
    const workspaces = yield* Ref.make<ReadonlyMap<string, Workspace>>(
      new Map()
    );
    const status = yield* SubscriptionRef.make<
      ReadonlyMap<string, ImportStatus>
    >(new Map());
    const gate = yield* Effect.makeSemaphore(1);
    const locks = new Map<string, Effect.Semaphore>();

    const lockFor = (key: string) => {
      const existing = locks.get(key);
      if (existing) {
        return existing;
      }
      const made = Effect.unsafeMakeSemaphore(1);
      locks.set(key, made);
      return made;
    };

    const setStatus = (workspaceId: string, next: ImportStatus) =>
      SubscriptionRef.update(status, (current) =>
        current.get(workspaceId) === next
          ? current
          : new Map(current).set(workspaceId, next)
      );

    const working = <A, E>(effect: Effect.Effect<A, E>) =>
      Effect.acquireUseRelease(
        STM.commit(TRef.update(busy, (n) => n + 1)),
        () => effect,
        () => STM.commit(TRef.update(busy, (n) => n - 1))
      );

    const claim = (key: string) =>
      Ref.modify(queued, (keys) =>
        keys.has(key) ? [false, keys] : [true, new Set(keys).add(key)]
      );

    const release = (key: string) =>
      Ref.update(queued, (keys) => {
        const rest = new Set(keys);
        rest.delete(key);
        return rest;
      });

    const enqueue = (input: TaskInput) =>
      Effect.gen(function* () {
        if (claims(input) && !(yield* claim(keyOf(input)))) {
          return;
        }
        const task: Task = {
          ...input,
          cursor: input.cursor ?? null,
          done: Option.fromNullable(input.done),
          seq: yield* Ref.getAndUpdate(seq, (n) => n + 1),
        };
        yield* STM.commit(
          task.background
            ? TQueue.offer(background, task)
            : TPriorityQueue.offer(urgent, task)
        );
      });

    const updateChannel = (
      workspaceId: string,
      conversationId: string,
      update: (channel: Channel) => Channel
    ) =>
      Ref.update(workspaces, (all) => {
        const workspace = all.get(workspaceId);
        const channel = workspace?.channels.get(conversationId);
        if (workspace === undefined || channel === undefined) {
          return all;
        }
        return new Map(all).set(workspaceId, {
          ...workspace,
          channels: new Map(workspace.channels).set(
            conversationId,
            update(channel)
          ),
        });
      });

    const send = (
      workspace: Workspace,
      conversationId: ExternalId,
      messages: readonly unknown[],
      backfill?: NonNullable<MessageImportBatch["backfill"]>
    ) =>
      api.importBatch(workspace.connection.workspaceId, {
        memberId: workspace.memberId,
        conversationId,
        messages,
        ...(backfill === undefined ? {} : { backfill }),
      });

    const historyPage = (workspace: Workspace, task: Task, channel: Channel) =>
      Effect.gen(function* () {
        const takeOver = task.rank === FOCUS;
        if (
          channel.backfill === "complete" ||
          (channel.backfill === "claimed" && !takeOver)
        ) {
          return;
        }
        const fresh = channel.before === null;
        const page = yield* web.history(workspace.connection.teamId, {
          channel: task.conversationId,
          limit: fresh ? HOT_PAGE : WARM_PAGE,
          latest: fresh ? null : channel.before,
        });
        const result = yield* send(
          workspace,
          task.conversationId,
          page.messages,
          { hasMore: page.hasMore, takeOver }
        );
        yield* updateChannel(
          task.workspaceId,
          task.conversationId,
          (current) => ({
            ...current,
            backfill: result.next === null ? "complete" : "partial",
            before: result.next,
            latest: fresh
              ? newestTs(page.messages, current.latest)
              : current.latest,
          })
        );
        if (result.next === null) {
          return;
        }
        const follow = {
          work: "history" as const,
          workspaceId: task.workspaceId,
          conversationId: task.conversationId,
          rootId: null,
          rank: HOT,
        };
        yield* enqueue({ ...follow, background: !takeOver });
      });

    const forwardFill = (workspace: Workspace, task: Task, channel: Channel) =>
      Effect.gen(function* () {
        const oldest = channel.forward?.oldest ?? channel.latest;
        let newest = channel.forward?.newest ?? channel.latest;
        let cursor: string | null = channel.forward?.cursor ?? null;
        const seen = new Set(cursor === null ? [] : [cursor]);
        for (let pageCount = 0; pageCount < MAX_TASK_PAGES; pageCount++) {
          const page: HistoryPage = yield* web.history(
            workspace.connection.teamId,
            {
              channel: task.conversationId,
              limit: WARM_PAGE,
              oldest,
              cursor,
            }
          );
          yield* send(workspace, task.conversationId, page.messages);
          newest = newestTs(page.messages, newest);
          const next = page.hasMore ? page.nextCursor : null;
          if (next === null || seen.has(next)) {
            const finalNewest = newest;
            return yield* updateChannel(
              task.workspaceId,
              task.conversationId,
              (current) => ({ ...current, latest: finalNewest, forward: null })
            );
          }
          seen.add(next);
          cursor = next;
          const progress: ForwardProgress = { cursor: next, newest, oldest };
          yield* updateChannel(
            task.workspaceId,
            task.conversationId,
            (current) => ({ ...current, forward: progress })
          );
        }
        yield* enqueue({
          work: "forward",
          workspaceId: task.workspaceId,
          conversationId: task.conversationId,
          rootId: null,
          rank: FORWARD,
          background: task.background,
        });
      });

    const threadFill = (workspace: Workspace, task: Task, rootId: string) =>
      Effect.gen(function* () {
        let cursor = task.cursor;
        const seen = new Set(cursor === null ? [] : [cursor]);
        for (let pageCount = 0; pageCount < MAX_TASK_PAGES; pageCount++) {
          const page: HistoryPage = yield* web.replies(
            workspace.connection.teamId,
            {
              channel: task.conversationId,
              rootId,
              limit: REPLIES_PAGE,
              cursor,
            }
          );
          yield* send(workspace, task.conversationId, page.messages);
          const next = page.hasMore ? page.nextCursor : null;
          if (next === null || seen.has(next)) {
            return;
          }
          seen.add(next);
          cursor = next;
        }
        yield* enqueue({
          work: "thread",
          workspaceId: task.workspaceId,
          conversationId: task.conversationId,
          rootId,
          cursor,
          rank: HOT,
          background: task.background,
        });
      });

    const execute = (task: Task) =>
      Effect.gen(function* () {
        const workspace = (yield* Ref.get(workspaces)).get(task.workspaceId);
        const channel = workspace?.channels.get(task.conversationId);
        if (workspace === undefined || channel === undefined) {
          return;
        }
        if (task.work === "thread" && task.rootId !== null) {
          return yield* threadFill(workspace, task, task.rootId);
        }
        if (task.work === "forward") {
          return yield* forwardFill(workspace, task, channel);
        }
        return yield* historyPage(workspace, task, channel);
      });

    const forget = (workspaceId: string) =>
      Ref.update(workspaces, (all) => {
        const rest = new Map(all);
        rest.delete(workspaceId);
        return rest;
      });

    const dropWorkspace = (workspaceId: string, next: ImportStatus) =>
      Effect.zipRight(forget(workspaceId), setStatus(workspaceId, next));

    const recover =
      (workspaceId: string, message: string) => (error: TaskError) => {
        const warn = Effect.logWarning(message).pipe(
          Effect.annotateLogs({ reason: error._tag })
        );
        if (
          error._tag === "ImportApiFailed" &&
          error.status === UNAUTHORIZED_STATUS
        ) {
          return Effect.zipRight(warn, forget(workspaceId));
        }
        return Option.match(fatalStatus(error), {
          onSome: (next) => dropWorkspace(workspaceId, next),
          onNone: () => warn,
        });
      };

    const runTask = (task: Task) =>
      (claims(task) ? release(keyOf(task)) : Effect.void).pipe(
        Effect.zipRight(
          lockFor(`${task.workspaceId}:${task.conversationId}`).withPermits(1)(
            execute(task)
          )
        ),
        Effect.provideService(SlackPriority, priorityOf(task)),
        Effect.catchAll(recover(task.workspaceId, "slack import task skipped")),
        Effect.ensuring(
          Option.match(task.done, {
            onNone: () => Effect.void,
            onSome: (done) => Deferred.succeed(done, undefined),
          })
        ),
        Effect.annotateLogs({
          work: task.work,
          conversationId: task.conversationId,
        }),
        Effect.withSpan("SlackImport.task", { attributes: { work: task.work } })
      );

    const lane = (take: STM.STM<Task>) =>
      Effect.forever(
        STM.commit(STM.tap(take, () => TRef.update(busy, (n) => n + 1))).pipe(
          Effect.flatMap((task) =>
            runTask(task).pipe(
              Effect.ensuring(STM.commit(TRef.update(busy, (n) => n - 1)))
            )
          )
        )
      );

    const takeUrgent = TPriorityQueue.take(urgent);
    const takeAny = STM.orElse(takeUrgent, () => TQueue.take(background));

    const queueWork = (
      workspaceId: string,
      ordered: readonly ImportPlanConversation[],
      counts: Parameters<typeof hasNewer>[0],
      resuming: ReadonlySet<string>
    ) =>
      Effect.forEach(
        ordered,
        (conversation) =>
          Effect.gen(function* () {
            const base = {
              workspaceId,
              conversationId: conversation.conversationId,
              rootId: null,
            };
            if (conversation.backfill === "claimed") {
              return;
            }
            if (conversation.backfill !== "complete") {
              yield* enqueue({
                ...base,
                work: "history",
                rank: HOT,
                background: conversation.backfill === "partial",
              });
            }
            if (
              hasNewer(counts, conversation) ||
              resuming.has(conversation.conversationId)
            ) {
              yield* enqueue({
                ...base,
                work: "forward",
                rank: FORWARD,
                background: false,
              });
            }
          }),
        { discard: true }
      );

    const loadWorkspace = (connection: SlackConnection) =>
      Effect.gen(function* () {
        const { teamId, workspaceId } = connection;
        const who = yield* web.identity(teamId);
        if (who.memberId !== connection.memberId) {
          return yield* dropWorkspace(workspaceId, "account_mismatch");
        }
        const plan = yield* api.plan(workspaceId);
        const counts = yield* web.counts(teamId).pipe(
          Effect.tapError((error) =>
            Effect.logWarning("slack counts unavailable").pipe(
              Effect.annotateLogs({ reason: error._tag })
            )
          ),
          Effect.option
        );
        const ordered = importOrder(plan.conversations, counts);
        const previous = (yield* Ref.get(workspaces)).get(workspaceId);
        const progressOf = (conversationId: string) =>
          previous?.channels.get(conversationId)?.forward ?? null;
        yield* Ref.update(workspaces, (all) =>
          new Map(all).set(workspaceId, {
            connection,
            memberId: plan.memberId,
            channels: new Map(
              ordered.map((conversation) => [
                conversation.conversationId,
                channelOf(
                  conversation,
                  progressOf(conversation.conversationId)
                ),
              ])
            ),
          })
        );
        const resuming = new Set(
          ordered
            .map((conversation) => conversation.conversationId)
            .filter((conversationId) => progressOf(conversationId) !== null)
        );
        yield* setStatus(workspaceId, "ok");
        yield* queueWork(workspaceId, ordered, counts, resuming);
      }).pipe(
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
        const known = yield* SubscriptionRef.get(status);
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
            Effect.annotateLogs({ reason: error._tag })
          )
        ),
        working,
        Effect.withSpan("SlackImport.refresh")
      );

    const refresh = (force: boolean) => gate.withPermits(1)(refreshAll(force));

    const focus = (request: ImportFocus) =>
      Effect.gen(function* () {
        if (!(yield* Ref.get(workspaces)).has(request.workspaceId)) {
          yield* refresh(false);
        }
        const done = yield* Deferred.make<void>();
        yield* enqueue({
          work: request._tag === "Thread" ? "thread" : "history",
          workspaceId: request.workspaceId,
          conversationId: ExternalId.make(request.conversationId),
          rootId: request._tag === "Thread" ? request.rootId : null,
          rank: FOCUS,
          background: false,
          done,
        });
        yield* Deferred.await(done).pipe(
          Effect.timeout(FOCUS_TIMEOUT),
          Effect.ignore
        );
      }).pipe(
        Effect.withSpan("SlackImport.focus", {
          attributes: { kind: request._tag },
        })
      );

    const idle = STM.commit(
      STM.all([
        TPriorityQueue.size(urgent),
        TQueue.size(background),
        TRef.get(busy),
      ]).pipe(
        STM.flatMap(([pending, deferred, running]) =>
          STM.check(() => pending + deferred + running === 0)
        )
      )
    );

    for (let i = 0; i < URGENT_LANES; i++) {
      yield* Effect.forkScoped(lane(takeUrgent));
    }
    for (let i = 0; i < BACKGROUND_LANES; i++) {
      yield* Effect.forkScoped(lane(takeAny));
    }
    yield* Effect.forkScoped(
      gate
        .withPermitsIfAvailable(1)(refreshAll(false))
        .pipe(
          Effect.repeat(Schedule.spaced(REFRESH_EVERY)),
          Effect.delay(REFRESH_EVERY)
        )
    );

    return SlackImport.of({
      focus,
      idle,
      refresh,
      statuses: status.changes,
    });
  })
);
