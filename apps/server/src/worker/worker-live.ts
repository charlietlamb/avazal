import { AccessLog } from "@avazal/access/access-log";
import { AccessJob } from "@avazal/access/domain/jobs";
import { ProposalChecks } from "@avazal/ai/services/scheduling/proposal-checks";
import { AmbientJob, isAmbientJob } from "@avazal/ambient/domain/jobs";
import { GithubEventsLive } from "@avazal/ambient/repositories/github-events";
import {
  GithubTriggerIntake,
  GithubTriggerIntakeLive,
} from "@avazal/ambient/services/github-trigger-intake";
import {
  CalendarJob,
  groupOf as calendarGroupOf,
} from "@avazal/calendar/domain/jobs";
import { CalendarSync } from "@avazal/calendar/services/calendar-sync";
import { ChatJob, chatGroupOf } from "@avazal/chat/domain/jobs";
import { ChatSync } from "@avazal/chat-sync/services/chat-sync";
import { CanvasChanges } from "@avazal/chat-sync/services/surfaces/canvas-changes";
import { IdentityWakes } from "@avazal/chat-sync/services/surfaces/identity-wakes";
import { ContactJob, contactGroupOf } from "@avazal/contacts/domain/jobs";
import { ContactJobHandler } from "@avazal/contacts/services/contact-ready-messages";
import { JobQueue, Outcome } from "@avazal/jobs";
import { groupOf, MailJob } from "@avazal/mail/domain/jobs";
import { Outbox } from "@avazal/mail/services/outbox/outbox";
import { MailSync } from "@avazal/mail/services/sync/sync-mailbox";
import {
  Clock,
  Config,
  Duration,
  Effect,
  Layer,
  Match,
  Option,
  Schema,
} from "effect";
import { CanvasChangesLive } from "../adapters/canvas-changes";
import { AmbientJobs, AmbientJobsLive } from "../assistant/ambient-jobs";
import { KeyJob, keyGroupOf } from "../keys/jobs";
import { KeyLifecycle } from "../keys/key-lifecycle";
import {
  CanvasSnapshotJob,
  canvasSnapshotGroupOf,
} from "../routes/shared/canvas-snapshot-job";
import {
  CanvasSnapshots,
  CanvasSnapshotsLive,
} from "../routes/shared/canvas-snapshots";
import { makeActivityGate } from "./activity-gate";
import { AiWorkerLive } from "./ai-worker-live";
import { attemptEach } from "./attempt-each";
import { finishWhenScopeDestroyed } from "./destroyed-scope";
import { CompletionWake, GithubWake, recoverWhenDue } from "./due-wakes";
import { GithubJob, isGithubJob } from "./github-jobs";
import { makeGithubReconciliation } from "./github-reconciliation";
import { GmailPullConfigLive, GmailPullLive } from "./gmail-pull";
import { LocalSchedulesLive } from "./local-schedules";
import { OutboxWorkerLive } from "./outbox-worker-live";
import { workerWarmUp } from "./warm-up";
import { RefreshWorkMergeJob, WorkCompletionJob } from "./work-completion-jobs";
import { makeWorkCompletionWorker } from "./work-completion-worker";

const WorkerJob = Schema.Union(
  MailJob,
  ContactJob,
  CalendarJob,
  ChatJob,
  KeyJob,
  GithubJob,
  RefreshWorkMergeJob,
  WorkCompletionJob,
  AmbientJob,
  AccessJob,
  CanvasSnapshotJob
);
const decodeWorkerJob = Schema.decodeUnknown(Schema.parseJson(WorkerJob));

const isContactJob = Schema.is(ContactJob);
const isCalendarJob = Schema.is(CalendarJob);
const isChatJob = Schema.is(ChatJob);
const isKeyJob = Schema.is(KeyJob);
const isAccessJob = Schema.is(AccessJob);
const isCanvasSnapshotJob = Schema.is(CanvasSnapshotJob);

const groupOfJob = (
  job: Exclude<
    typeof WorkerJob.Type,
    | KeyJob
    | GithubJob
    | typeof WorkCompletionJob.Type
    | typeof RefreshWorkMergeJob.Type
    | AmbientJob
    | AccessJob
  >
) => {
  if (isCanvasSnapshotJob(job)) {
    return canvasSnapshotGroupOf(job);
  }
  if (isChatJob(job)) {
    return chatGroupOf(job);
  }
  if (isContactJob(job)) {
    return contactGroupOf(job);
  }
  return isCalendarJob(job) ? calendarGroupOf(job) : groupOf(job);
};

export const MailWorkerLive = Layer.scopedDiscard(
  Effect.gen(function* () {
    const queue = yield* JobQueue;
    const warmUp = yield* workerWarmUp;
    const canvasChanges = yield* CanvasChanges;
    const canvasSnapshots = yield* CanvasSnapshots;
    const identityWakes = yield* Effect.serviceOption(IdentityWakes);
    const mailSync = yield* MailSync;
    const outbox = yield* Outbox;
    const contacts = yield* ContactJobHandler;
    const calendarSync = yield* CalendarSync;
    const proposalChecks = yield* ProposalChecks;
    const chatSync = yield* ChatSync;
    const keys = yield* KeyLifecycle;
    const github = yield* makeGithubReconciliation;
    const githubTriggers = yield* GithubTriggerIntake;
    const completion = yield* makeWorkCompletionWorker;
    const staleGate = yield* makeActivityGate();
    const chatGate = yield* makeActivityGate();
    const githubWake = yield* GithubWake;
    const completionWake = yield* CompletionWake;
    const ambient = yield* AmbientJobs;
    const accessLog = yield* AccessLog;

    const handle = (job: typeof WorkerJob.Type) =>
      Effect.gen(function* () {
        if (isGithubJob(job)) {
          yield* Match.valueTags(job, {
            ReconcileGithubDelivery: ({ deliveryId }) =>
              github.process(deliveryId).pipe(Effect.ignoreLogged),
            MatchGithubDelivery: ({ deliveryId }) =>
              githubTriggers.process(deliveryId),
          });
          return Outcome.Done();
        }
        if (job._tag === "CompleteWorkItem") {
          yield* completion
            .processId(job.operationId)
            .pipe(Effect.ignoreLogged);
          return Outcome.Done();
        }
        if (job._tag === "RefreshWorkMerge") {
          yield* github
            .refreshWork(job.organizationId, job.workItemId)
            .pipe(Effect.ignoreLogged);
          return Outcome.Done();
        }
        if (isAmbientJob(job)) {
          yield* ambient.handle(job);
          return Outcome.Done();
        }
        if (isAccessJob(job)) {
          yield* accessLog.prune;
          return Outcome.Done();
        }
        if (isKeyJob(job)) {
          return yield* keys
            .handle(job)
            .pipe(
              Effect.annotateLogs({ group: keyGroupOf(job), job: job._tag })
            );
        }
        yield* Match.valueTags(job, {
          Sync: ({ accountId, historyId }) =>
            mailSync.sync(
              accountId,
              historyId === undefined ? "sweep" : "push",
              historyId
            ),
          HydrateMessages: ({ accountId, messageIds }) =>
            mailSync.hydrateMessages(accountId, messageIds),
          BackfillPage: ({ accountId, ...page }) =>
            mailSync.backfillPage(accountId, page),
          RenewWatch: ({ accountId }) => mailSync.renewWatch(accountId),
          PushChanges: ({ accountId }) => mailSync.pushChanges(accountId),
          ReconcileLabels: ({ accountId }) =>
            mailSync.reconcileLabels(accountId),
          RenewWatches: () =>
            attemptEach([mailSync.renewWatches(), calendarSync.renewWatches()]),
          SweepStale: () =>
            staleGate.run(
              attemptEach([
                mailSync.sweepStale(),
                calendarSync.sweepStale(),
                outbox.sweep(),
              ])
            ),
          CalendarSync: ({ accountId, calendarId }) =>
            calendarSync
              .sync(accountId, calendarId, "push")
              .pipe(Effect.tap(() => proposalChecks.recheck(accountId))),
          CalendarBackfill: ({ accountId }) => calendarSync.backfill(accountId),
          RenewCalendarWatch: ({ accountId, calendarId }) =>
            calendarSync.renewWatch(accountId, calendarId),
          ExtendCalendarWindow: () =>
            Effect.asVoid(calendarSync.extendWindows()),
          ProjectContacts: contacts.handle,
          BackfillContacts: contacts.handle,
          ProjectMeetings: contacts.handle,
          ChatIngest: (ingest) =>
            chatSync
              .handle(ingest)
              .pipe(
                Effect.provideService(CanvasChanges, canvasChanges),
                (effect) =>
                  Option.isSome(identityWakes)
                    ? Effect.provideService(
                        effect,
                        IdentityWakes,
                        identityWakes.value
                      )
                    : effect
              ),
          ChatWorkspaceSync: chatSync.handle,
          ChatBackfill: chatSync.handle,
          ChatHistoryStep: chatSync.handle,
          ChatFetchReplies: chatSync.handle,
          ChatSnapshotList: chatSync.handle,
          ChatReconcile: chatSync.handle,
          ChatRefreshReads: chatSync.handle,
          ChatSyncMemberships: chatSync.handle,
          ChatPollPresence: chatSync.handle,
          ChatSyncRosters: chatSync.handle,
          ChatResolveMembers: chatSync.handle,
          ChatDelete: chatSync.handle,
          ChatSweep: (sweep) => chatGate.run(chatSync.handle(sweep)),
          ChatFollowUps: chatSync.handle,
          ChatBotInspect: chatSync.handle,
          SnapshotCanvas: ({ workspaceId, fileId }) =>
            canvasSnapshots.refresh(workspaceId, fileId),
        }).pipe(
          Effect.annotateLogs({
            group: groupOfJob(job),
            job: job._tag,
          })
        );
        return Outcome.Done();
      }).pipe(
        finishWhenScopeDestroyed,
        Effect.catchTag("RateLimited", ({ retryAfter }) =>
          Effect.logInfo("job deferred, rate limited").pipe(
            Effect.annotateLogs({
              retryAfterMs: Duration.toMillis(retryAfter),
            }),
            Effect.as(Outcome.Defer(retryAfter))
          )
        )
      );

    yield* Effect.forkScoped(
      recoverWhenDue(
        githubWake,
        "GitHub reconciliation recovery failed",
        "15 seconds",
        github.recover()
      )
    );
    yield* Effect.forkScoped(
      recoverWhenDue(
        completionWake,
        "Work completion recovery failed",
        "5 seconds",
        completion.recover()
      )
    );
    yield* Effect.forkScoped(
      queue
        .consume((delivery) =>
          Effect.flatMap(decodeWorkerJob(delivery.body), (job) => {
            if (job._tag !== "ChatIngest") {
              return handle(job);
            }
            return Effect.flatMap(Clock.currentTimeMillis, (startedAt) =>
              handle(job).pipe(
                Effect.withSpan("ChatIngest.worker", {
                  attributes: {
                    deliveryId: job.deliveryId,
                    workspaceId: job.workspaceId,
                    queuedAt: job.queuedAt,
                    queueMessageId: delivery.queueMessageId,
                    receiveCount: delivery.receiveCount,
                    sqsSentAt: delivery.sentAt,
                    receivedAt: delivery.receivedAt,
                    startedAt,
                  },
                })
              )
            );
          })
        )
        .pipe(Effect.delay(warmUp))
    );
    yield* Effect.logInfo("worker polling");
  })
).pipe(
  Layer.provide(
    Layer.mergeAll(
      CanvasChangesLive,
      CanvasSnapshotsLive,
      AmbientJobsLive,
      GithubTriggerIntakeLive.pipe(Layer.provide(GithubEventsLive))
    )
  )
);

export const WorkerLive = Layer.unwrapEffect(
  Config.boolean("WORKER_ENABLED").pipe(
    Config.withDefault(false),
    Effect.map((enabled) =>
      enabled
        ? Layer.mergeAll(
            MailWorkerLive,
            AiWorkerLive,
            OutboxWorkerLive,
            LocalSchedulesLive,
            GmailPullLive.pipe(Layer.provide(GmailPullConfigLive))
          )
        : Layer.empty
    )
  )
);
