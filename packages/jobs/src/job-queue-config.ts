import { Config } from "effect";

export const DEFAULT_JOB_TIMEOUT_SECONDS = 600;
export const DEFAULT_MAX_RECEIVES = 5;
export const DEFAULT_RETRY_DELAYS_SECONDS: readonly number[] = [
  15, 60, 240, 900,
];

export interface JobQueueConfigShape {
  readonly batchSize: number;
  readonly concurrency: number;
  readonly jobTimeoutSeconds?: number;
  readonly maxReceives?: number;
  readonly queueUrl: string;
  readonly retryDelaysSeconds?: readonly number[];
  readonly visibilityTimeoutSeconds: number;
  readonly waitTimeSeconds: number;
}

export interface QueueEnv {
  readonly batchSize: number;
  readonly concurrency: number;
  readonly queue: string;
  readonly queueUrl?: Config.Config<string>;
  readonly workers?: string;
}

export const jobQueueConfig = (
  env: QueueEnv
): Config.Config<JobQueueConfigShape> =>
  Config.all({
    queueUrl: env.queueUrl ?? Config.string(`${env.queue}_QUEUE_URL`),
    waitTimeSeconds: Config.integer(`${env.queue}_QUEUE_WAIT_SECONDS`).pipe(
      Config.withDefault(20)
    ),
    visibilityTimeoutSeconds: Config.integer(
      `${env.queue}_QUEUE_VISIBILITY_SECONDS`
    ).pipe(Config.withDefault(60)),
    batchSize: Config.succeed(env.batchSize),
    concurrency: Config.integer(
      `${env.workers ?? env.queue}_WORKER_CONCURRENCY`
    ).pipe(Config.withDefault(env.concurrency)),
    jobTimeoutSeconds: Config.integer("JOB_TIMEOUT_SECONDS").pipe(
      Config.withDefault(DEFAULT_JOB_TIMEOUT_SECONDS)
    ),
  });
