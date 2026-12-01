import { HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { OutboxApi } from "../api/mail/outbox";
import { ScheduledSend } from "../mail/api/outbox";
import { OutboxId, RescheduleRequest } from "../mail/sending/outbox";
import { AgentAuthentication } from "./agent-authentication";
import { endpointOf, rpcFrom, rpcList } from "./rpc";

const OUTBOX_ID =
  "outboxId is returned by threads_reply and drafts_send, or listed by outbox_list.";

const OutboxRef = Schema.Struct({ outboxId: OutboxId });

export class PublicOutboxApi extends HttpApiGroup.make("outbox")
  .add(
    rpcList("outbox", "list", endpointOf(OutboxApi, "scheduled"), {
      scope: "mail:read",
      risk: "read",
      summary: "List scheduled emails",
      description:
        "Lists emails waiting to go out, whether scheduled for later or still inside their undo window, soonest first. Each item's id is the outboxId the other outbox_ operations take.",
      item: ScheduledSend,
    })
  )
  .add(
    rpcFrom("outbox", "cancel", endpointOf(OutboxApi, "cancel"), {
      scope: "mail:write",
      risk: "inApp",
      summary: "Undo or unschedule a send",
      description: `Stops an email before it leaves and puts it back as a draft, which comes back in the result. ${OUTBOX_ID} Fails with AlreadySent once it has gone.`,
    }).setPayload(OutboxRef)
  )
  .add(
    rpcFrom("outbox", "reschedule", endpointOf(OutboxApi, "reschedule"), {
      scope: "mail:send",
      risk: "outward",
      summary: "Change when a scheduled email sends",
      description: `Moves a waiting email to sendAt, which must be in the next year. ${OUTBOX_ID}`,
    }).setPayload(
      Schema.Struct({ ...OutboxRef.fields, ...RescheduleRequest.fields })
    )
  )
  .add(
    rpcFrom("outbox", "send_now", endpointOf(OutboxApi, "sendNow"), {
      scope: "mail:send",
      risk: "outward",
      summary: "Send a scheduled email now",
      description: `Sends a waiting email immediately instead of at its scheduled time. ${OUTBOX_ID}`,
    }).setPayload(OutboxRef)
  )
  .middleware(AgentAuthentication) {}
