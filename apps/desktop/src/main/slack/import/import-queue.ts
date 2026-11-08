import {
  Effect,
  Option,
  Order,
  Ref,
  type Scope,
  STM,
  TPriorityQueue,
  TQueue,
  TRef,
} from "effect";
import { claims, type ImportJob, type JobInput, keyOf } from "./import-task";

export interface ImportLanes {
  readonly background: number;
  readonly urgent: number;
}

interface ImportQueue {
  readonly idle: Effect.Effect<void>;
  readonly offer: (input: JobInput) => Effect.Effect<boolean>;
  readonly start: (
    work: (job: ImportJob) => Effect.Effect<void>
  ) => Effect.Effect<void, never, Scope.Scope>;
  readonly track: <A, E, R>(
    effect: Effect.Effect<A, E, R>
  ) => Effect.Effect<A, E, R>;
}

const jobOrder = Order.combine(
  Order.mapInput(Order.number, (job: ImportJob) => job.rank),
  Order.mapInput(Order.number, (job: ImportJob) => job.seq)
);

export const makeImportQueue = (lanes: ImportLanes) =>
  Effect.gen(function* () {
    const urgent = yield* STM.commit(TPriorityQueue.empty<ImportJob>(jobOrder));
    const background = yield* STM.commit(TQueue.unbounded<ImportJob>());
    const busy = yield* STM.commit(TRef.make(0));
    const seq = yield* Ref.make(0);
    const queued = yield* Ref.make<ReadonlySet<string>>(new Set());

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

    const offer = (input: JobInput) =>
      Effect.gen(function* () {
        if (claims(input) && !(yield* claim(keyOf(input.task)))) {
          return false;
        }
        const job: ImportJob = {
          background: input.background,
          done: Option.fromNullable(input.done),
          rank: input.rank,
          seq: yield* Ref.getAndUpdate(seq, (n) => n + 1),
          task: input.task,
        };
        yield* STM.commit(
          job.background
            ? TQueue.offer(background, job)
            : TPriorityQueue.offer(urgent, job)
        );
        return true;
      });

    const track = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
      Effect.acquireUseRelease(
        STM.commit(TRef.update(busy, (n) => n + 1)),
        () => effect,
        () => STM.commit(TRef.update(busy, (n) => n - 1))
      );

    const survive = (effect: Effect.Effect<void>, job: ImportJob) =>
      Effect.catchAllDefect(effect, (defect) =>
        Effect.logError("slack import task died", defect).pipe(
          Effect.annotateLogs({
            work: job.task._tag,
            conversationId: job.task.conversationId,
          })
        )
      );

    const takeUrgent = TPriorityQueue.take(urgent);
    const takeAny = STM.orElse(takeUrgent, () => TQueue.take(background));

    const lane =
      (take: STM.STM<ImportJob>) =>
      (work: (job: ImportJob) => Effect.Effect<void>) =>
        Effect.forever(
          STM.commit(STM.tap(take, () => TRef.update(busy, (n) => n + 1))).pipe(
            Effect.flatMap((job) =>
              (claims(job) ? release(keyOf(job.task)) : Effect.void).pipe(
                Effect.zipRight(survive(work(job), job)),
                Effect.ensuring(STM.commit(TRef.update(busy, (n) => n - 1)))
              )
            )
          )
        );

    const start = (work: (job: ImportJob) => Effect.Effect<void>) =>
      Effect.all(
        [
          Effect.replicateEffect(
            Effect.forkScoped(lane(takeUrgent)(work)),
            lanes.urgent
          ),
          Effect.replicateEffect(
            Effect.forkScoped(lane(takeAny)(work)),
            lanes.background
          ),
        ],
        { discard: true }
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

    return { idle, offer, start, track } satisfies ImportQueue;
  });
