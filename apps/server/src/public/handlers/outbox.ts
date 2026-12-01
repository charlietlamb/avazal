import { PublicApi } from "@avazal/schema/public/public-api";
import { HttpApiBuilder } from "@effect/platform";
import { delegate } from "../delegate";
import { paginate, timeOf } from "../page";

export const PublicOutboxLive = HttpApiBuilder.group(
  PublicApi,
  "outbox",
  (handlers) =>
    handlers
      .handle("list", ({ payload }) =>
        paginate(
          "outbox.list",
          payload,
          {
            key: (send) => [timeOf(send.sendAt), send.id],
            order: ["asc", "asc"],
          },
          (api) => api.outbox.scheduled({ urlParams: { status: "scheduled" } })
        )
      )
      .handle("cancel", ({ payload }) =>
        delegate((api) => api.outbox.cancel({ path: payload }))
      )
      .handle("reschedule", ({ payload: { outboxId, ...request } }) =>
        delegate((api) =>
          api.outbox.reschedule({ path: { outboxId }, payload: request })
        )
      )
      .handle("send_now", ({ payload }) =>
        delegate((api) => api.outbox.sendNow({ path: payload }))
      )
);
