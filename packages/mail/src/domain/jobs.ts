import { dedupHash } from "@avazal/jobs/dedup-hash";
import { MailAccountId, MailMessageId } from "@avazal/schema/mail/events";
import { Schema } from "effect";

export const BackfillPhase = Schema.Literal("headers", "sentBodies");
export type BackfillPhase = typeof BackfillPhase.Type;

export const MailJob = Schema.Union(
  Schema.TaggedStruct("Sync", {
    accountId: MailAccountId,
    historyId: Schema.optional(Schema.String),
  }),
  Schema.TaggedStruct("HydrateMessages", {
    accountId: MailAccountId,
    messageIds: Schema.Array(MailMessageId),
  }),
  Schema.TaggedStruct("BackfillPage", {
    accountId: MailAccountId,
    phase: BackfillPhase,
    pageToken: Schema.optional(Schema.String),
    afterSeconds: Schema.optional(Schema.Number),
  }),
  Schema.TaggedStruct("RenewWatch", { accountId: MailAccountId }),
  Schema.TaggedStruct("PushChanges", { accountId: MailAccountId }),
  Schema.TaggedStruct("ReconcileLabels", {
    accountId: MailAccountId,
    onlyIfDrifted: Schema.optionalWith(Schema.Boolean, {
      default: () => false,
    }),
  }),
  Schema.TaggedStruct("RenewWatches", {}),
  Schema.TaggedStruct("SweepStale", {})
);

const SCHEDULE_GROUP = "schedules";

export const groupOf = (job: MailJob) => {
  if (!("accountId" in job && job.accountId)) {
    return SCHEDULE_GROUP;
  }
  return job._tag === "BackfillPage"
    ? `${job.accountId}:backfill`
    : job.accountId;
};
export type MailJob = typeof MailJob.Type;

export const encodeMailJob = Schema.encodeSync(Schema.parseJson(MailJob));
export const decodeMailJob = Schema.decodeUnknown(Schema.parseJson(MailJob));

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;

type DedupWindow = "content" | "hour" | "minute" | "unique";

const windowOf = (job: MailJob): DedupWindow => {
  switch (job._tag) {
    case "Sync":
      return job.historyId === undefined ? "minute" : "content";
    case "BackfillPage":
      return job.pageToken === undefined ? "minute" : "content";
    case "RenewWatches":
    case "SweepStale":
    case "ReconcileLabels":
      return "minute";
    case "RenewWatch":
    case "PushChanges":
      return "unique";
    default:
      return "content";
  }
};

const windowKey: Record<DedupWindow, (nowMillis: number) => string> = {
  content: () => "",
  hour: (nowMillis) => `|${Math.floor(nowMillis / HOUR_MS)}`,
  minute: (nowMillis) => `|${Math.floor(nowMillis / MINUTE_MS)}`,
  unique: (nowMillis) => `|${nowMillis}`,
};

export const deduplicationId = (job: MailJob, nowMillis: number) =>
  dedupHash(`${encodeMailJob(job)}${windowKey[windowOf(job)](nowMillis)}`);
