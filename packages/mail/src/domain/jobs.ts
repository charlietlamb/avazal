import { createHash } from "node:crypto";
import { Schema } from "effect";
import { MailAccountId } from "./account";
import { MailMessageId } from "./events";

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
  Schema.TaggedStruct("RenewWatch", { accountId: MailAccountId })
);
export type MailJob = typeof MailJob.Type;

export const encodeMailJob = Schema.encodeSync(Schema.parseJson(MailJob));
export const decodeMailJob = Schema.decodeUnknown(Schema.parseJson(MailJob));

const MINUTE_MS = 60_000;

const startsWork = (job: MailJob) => {
  switch (job._tag) {
    case "Sync":
      return job.historyId === undefined;
    case "BackfillPage":
      return job.pageToken === undefined;
    case "RenewWatch":
      return true;
    default:
      return false;
  }
};

export const deduplicationId = (job: MailJob, nowMillis: number) => {
  const window = startsWork(job) ? `|${Math.floor(nowMillis / MINUTE_MS)}` : "";
  return createHash("sha256")
    .update(`${encodeMailJob(job)}${window}`)
    .digest("hex");
};
