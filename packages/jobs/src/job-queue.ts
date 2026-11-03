import { summarizeCause } from "@avazal/crypto/log-redaction";
import {
  ChangeMessageVisibilityCommand,
  DeleteMessageCommand,
  type Message,
  ReceiveMessageCommand,
  SendMessageCommand,
  type SQSClient,
} from "@aws-sdk/client-sqs";
import {
  Array as Arr,
  Cause,
  Config,
  Context,
  Duration,
  Effect,
  Fiber,
  Layer,
  Option,
  Ref,
  Schedule,
  Schema,
} from "effect";
import { type JobQueueConfigShape, jobQueueConfig } from "./job-queue-config";
import { SqsClient } from "./sqs-client";

const MAX_VISIBILITY_SECONDS = 43_200;
const DEFAULT_JOB_TIMEOUT_SECONDS = 600;
const MAX_DELAY_SECONDS = 900;
const MIN_DEFER_SECONDS = 1;
const RECEIVE_BACKOFF = Schedule.exponential("1 second").pipe(
  Schedule.union(Schedule.spaced("30 seconds")),
  Schedule.jittered
);
const RESEND_AFTER_RECEIVES = 3;

export interface Envelope {
  readonly body: string;
  readonly deduplicationId: string;
  readonly delaySeconds?: number;
  readonly groupId: string;
}

export interface Delivery {
  readonly body: string;
  readonly groupId: string;
  readonly receiveCount: number;
}

export type Outcome =
  | { readonly _tag: "Done" }
  | { readonly _tag: "Defer"; readonly after: Duration.Duration };

export const Outcome = {
  Done: (): Outcome => ({ _tag: "Done" }),
  Defer: (after: Duration.Duration): Outcome => ({ _tag: "Defer", after }),
};

export class JobQueueError extends Schema.TaggedError<JobQueueError>()(
  "JobQueueError",
  { reason: Schema.String, cause: Schema.Defect }
) {}

export interface JobQueueShape {
  readonly consume: <R>(
    handle: (delivery: Delivery) => Effect.Effect<Outcome, unknown, R>
  ) => Effect.Effect<void, never, R>;
  readonly send: (envelope: Envelope) => Effect.Effect<void, JobQueueError>;
}

export class JobQueue extends Context.Tag("@avazal/jobs/JobQueue")<
  JobQueue,
  JobQueueShape
>() {}

const sqs = <A>(reason: string, run: (signal: AbortSignal) => Promise<A>) =>
  Effect.tryPromise({
    try: run,
    catch: (cause) => new JobQueueError({ reason, cause }),
  });

export const delaySeconds = (seconds: number) =>
  Math.min(MAX_DELAY_SECONDS, Math.max(0, Math.ceil(seconds)));

const visibilitySeconds = (duration: Duration.Duration) =>
  Math.min(
    MAX_VISIBILITY_SECONDS,
    Math.max(MIN_DEFER_SECONDS, Math.ceil(Duration.toSeconds(duration)))
  );

export const isFifoQueue = (queueUrl: string) => queueUrl.endsWith(".fifo");

export const makeJobQueue = (
  client: SQSClient,
  config: JobQueueConfigShape
): Effect.Effect<JobQueueShape> =>
  Effect.gen(function* () {
    const QueueUrl = config.queueUrl;
    const jobTimeout = yield* Config.integer("JOB_TIMEOUT_SECONDS").pipe(
      Config.withDefault(DEFAULT_JOB_TIMEOUT_SECONDS),
      Effect.orElseSucceed(() => DEFAULT_JOB_TIMEOUT_SECONDS)
    );
    const receiveFailing = yield* Ref.make(false);
    const fifo = isFifoQueue(QueueUrl);
    const groupOf = (message: Message) =>
      fifo
        ? (message.Attributes?.MessageGroupId ?? "")
        : (message.MessageId ?? "");

    const changeVisibility = (message: Message, seconds: number) =>
      sqs("change visibility failed", (abortSignal) =>
        client.send(
          new ChangeMessageVisibilityCommand({
            QueueUrl,
            ReceiptHandle: message.ReceiptHandle,
            VisibilityTimeout: seconds,
          }),
          { abortSignal }
        )
      );

    const remove = (message: Message) =>
      sqs("delete failed", (abortSignal) =>
        client.send(
          new DeleteMessageCommand({
            QueueUrl,
            ReceiptHandle: message.ReceiptHandle,
          }),
          { abortSignal }
        )
      );

    const send = (envelope: Envelope) =>
      sqs("send failed", (abortSignal) =>
        client.send(
          new SendMessageCommand({
            QueueUrl,
            MessageBody: envelope.body,
            ...(fifo
              ? {
                  MessageGroupId: envelope.groupId,
                  MessageDeduplicationId: envelope.deduplicationId,
                }
              : {}),
            ...(fifo || envelope.delaySeconds === undefined
              ? {}
              : { DelaySeconds: delaySeconds(envelope.delaySeconds) }),
          }),
          { abortSignal }
        )
      ).pipe(Effect.asVoid);

    const heartbeat = (message: Message) =>
      changeVisibility(message, config.visibilityTimeoutSeconds).pipe(
        Effect.retry(
          Schedule.spaced("1 second").pipe(Schedule.upTo("5 seconds"))
        ),
        Effect.delay(Duration.seconds(config.visibilityTimeoutSeconds / 2)),
        Effect.forever
      );

    const receive = sqs("receive failed", (abortSignal) =>
      client.send(
        new ReceiveMessageCommand({
          QueueUrl,
          MaxNumberOfMessages: config.batchSize,
          WaitTimeSeconds: config.waitTimeSeconds,
          VisibilityTimeout: config.visibilityTimeoutSeconds,
          MessageSystemAttributeNames: [
            "MessageGroupId",
            "ApproximateReceiveCount",
          ],
        }),
        { abortSignal }
      )
    ).pipe(
      Effect.map((output) => output.Messages ?? []),
      Effect.tap(() =>
        Effect.whenEffect(
          Effect.logInfo("job queue receive recovered"),
          Ref.getAndSet(receiveFailing, false)
        )
      ),
      Effect.tapError((error) =>
        Effect.unlessEffect(
          Effect.logWarning(
            "job queue receive failed, backing off",
            Cause.die(error.cause)
          ),
          Ref.getAndSet(receiveFailing, true)
        )
      ),
      Effect.annotateLogs({ queueUrl: QueueUrl }),
      Effect.retry(RECEIVE_BACKOFF),
      Effect.orDie
    );

    const defer = (
      message: Message,
      receiveCount: number,
      after: Duration.Duration
    ) =>
      receiveCount >= RESEND_AFTER_RECEIVES
        ? Effect.zipRight(
            send({
              groupId: groupOf(message),
              deduplicationId: `${message.MessageId}:${receiveCount}`,
              body: message.Body ?? "",
            }),
            remove(message)
          )
        : changeVisibility(message, visibilitySeconds(after));

    const consume = <R>(
      handle: (delivery: Delivery) => Effect.Effect<Outcome, unknown, R>
    ) => {
      const settle = (
        message: Message,
        beat: Fiber.RuntimeFiber<never, JobQueueError>
      ) =>
        Effect.gen(function* () {
          const delivery = {
            groupId: groupOf(message),
            body: message.Body ?? "",
            receiveCount: Number(
              message.Attributes?.ApproximateReceiveCount ?? 1
            ),
          };
          const outcome = yield* Effect.interruptible(handle(delivery)).pipe(
            Effect.timeout(Duration.seconds(jobTimeout)),
            Effect.raceFirst(Effect.interruptible(Fiber.join(beat))),
            Effect.sandbox,
            Effect.tapError((cause) =>
              Effect.logWarning("job failed").pipe(
                Effect.annotateLogs({
                  groupId: delivery.groupId,
                  failure: summarizeCause(cause),
                })
              )
            ),
            Effect.option
          );
          yield* Fiber.interrupt(beat);
          if (Option.isNone(outcome)) {
            return false;
          }
          if (outcome.value._tag === "Done") {
            yield* remove(message);
            return true;
          }
          yield* defer(message, delivery.receiveCount, outcome.value.after);
          return false;
        });

      const settleGroup = (
        messages: readonly Message[],
        beats: ReadonlyMap<Message, Fiber.RuntimeFiber<never, JobQueueError>>
      ) =>
        Effect.gen(function* () {
          for (const [index, message] of messages.entries()) {
            const beat = beats.get(message);
            if (beat && !(yield* settle(message, beat))) {
              yield* Effect.forEach(messages.slice(index + 1), (rest) => {
                const restBeat = beats.get(rest);
                return Effect.zipRight(
                  restBeat ? Fiber.interrupt(restBeat) : Effect.void,
                  changeVisibility(rest, 0)
                );
              });
              return;
            }
          }
        }).pipe(
          Effect.tapErrorCause((cause) =>
            Effect.logWarning("job settle failed", cause)
          ),
          Effect.ignore
        );

      const settleBatch = (batch: readonly Message[]) =>
        Effect.gen(function* () {
          const beats = new Map<
            Message,
            Fiber.RuntimeFiber<never, JobQueueError>
          >();
          for (const message of batch) {
            beats.set(
              message,
              yield* Effect.forkScoped(Effect.interruptible(heartbeat(message)))
            );
          }
          yield* Effect.forEach(
            Object.values(Arr.groupBy(batch, groupOf)),
            (group) => settleGroup(group, beats),
            { concurrency: "unbounded", discard: true }
          );
        }).pipe(Effect.scoped, Effect.uninterruptible);

      const poll = receive.pipe(Effect.flatMap(settleBatch), Effect.forever);

      return Effect.forEach(Arr.range(1, config.concurrency), () => poll, {
        concurrency: "unbounded",
        discard: true,
      });
    };

    return JobQueue.of({
      send: (envelope) =>
        send(envelope).pipe(
          Effect.withSpan("JobQueue.send"),
          Effect.annotateLogs({ groupId: envelope.groupId })
        ),
      consume: (handle) =>
        consume(handle).pipe(Effect.withSpan("JobQueue.consume")),
    });
  });

const MainQueueConfig = jobQueueConfig({
  queue: "MAIL",
  batchSize: 1,
  concurrency: 10,
});

export const JobQueueWith = (config: JobQueueConfigShape) =>
  Layer.effect(
    JobQueue,
    Effect.flatMap(SqsClient, (client) => makeJobQueue(client, config))
  );

export const JobQueueLive = Layer.unwrapEffect(
  Effect.map(MainQueueConfig, JobQueueWith)
);
