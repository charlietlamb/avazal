import { RestoredDraft, ScheduledSend } from "@avazal/schema/mail/api/outbox";
import {
  type OutboxId,
  RescheduleRequest,
} from "@avazal/schema/mail/sending/outbox";
import { Schema } from "effect";
import { jsonBody, request } from "@/lib/network/api";

const decodeRestored = Schema.decodeUnknownSync(RestoredDraft);
const decodeScheduled = Schema.decodeUnknownSync(ScheduledSend);
const decodeScheduledList = Schema.decodeUnknownSync(
  Schema.Array(ScheduledSend)
);
const encodeReschedule = Schema.encodeSync(RescheduleRequest);

const outboxPath = (outboxId: OutboxId) =>
  `/v1/mail/outbox/${encodeURIComponent(outboxId)}`;

export const cancelSend = async (outboxId: OutboxId) => {
  const response = await request(`${outboxPath(outboxId)}/cancel`, {
    method: "POST",
  });
  return decodeRestored(await response.json());
};

export const rescheduleSend = async ({
  outboxId,
  sendAt,
}: {
  readonly outboxId: OutboxId;
  readonly sendAt: Date;
}) => {
  const response = await request(
    `${outboxPath(outboxId)}/reschedule`,
    jsonBody("POST", encodeReschedule({ sendAt }))
  );
  return decodeScheduled(await response.json());
};

export const listScheduledSends = async (signal?: AbortSignal) => {
  const response = await request("/v1/mail/outbox?status=scheduled", {
    signal,
  });
  return decodeScheduledList(await response.json());
};

export const sendNow = async (outboxId: OutboxId) => {
  const response = await request(`${outboxPath(outboxId)}/send-now`, {
    method: "POST",
  });
  return decodeScheduled(await response.json());
};
