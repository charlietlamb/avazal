import type { OutboxId } from "@avazal/schema/outbox";
import { RestoredDraft } from "@avazal/schema/outbox-api";
import { Schema } from "effect";
import { request } from "@/mail/mail-api";

const decodeRestored = Schema.decodeUnknownSync(RestoredDraft);

export const cancelSend = async (outboxId: OutboxId) => {
  const response = await request(
    `/v1/mail/outbox/${encodeURIComponent(outboxId)}/cancel`,
    { method: "POST" }
  );
  return decodeRestored(await response.json());
};
