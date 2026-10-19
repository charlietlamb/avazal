import { createHash } from "node:crypto";
import { Schema } from "effect";
import { MailAccountId } from "./account";
import { MailMessageId } from "./events";

export const BackfillPhase = Schema.Literal("headers", "spam", "sentBodies");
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
  Schema.TaggedStruct("RenewWatches", {}),
  Schema.TaggedStruct("SweepStale", {}),
  Schema.TaggedStruct("CheckSendingDomains", {
    accountId: Schema.optional(MailAccountId),
  }),
  Schema.TaggedStruct("PullPostmaster", {})
);

export const SCHEDULE_GROUP = "schedules";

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

type DedupWindow = "content" | "minute" | "unique";

const windowOf = (job: MailJob): DedupWindow => {
  switch (job._tag) {
    case "Sync":
      return job.historyId === undefined ? "minute" : "content";
    case "BackfillPage":
      return job.pageToken === undefined ? "minute" : "content";
    case "RenewWatches":
    case "SweepStale":
    case "CheckSendingDomains":
    case "PullPostmaster":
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
  minute: (nowMillis) => `|${Math.floor(nowMillis / MINUTE_MS)}`,
  unique: (nowMillis) => `|${nowMillis}`,
};

export const deduplicationId = (job: MailJob, nowMillis: number) =>
  createHash("sha256")
    .update(`${encodeMailJob(job)}${windowKey[windowOf(job)](nowMillis)}`)
    .digest("hex");
