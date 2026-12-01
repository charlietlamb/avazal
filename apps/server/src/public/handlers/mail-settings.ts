import { PublicApi } from "@avazal/schema/public/public-api";
import { HttpApiBuilder } from "@effect/platform";
import { delegate } from "../delegate";
import { paginate } from "../page";

export const PublicMailboxesLive = HttpApiBuilder.group(
  PublicApi,
  "mailboxes",
  (handlers) =>
    handlers
      .handle("list", ({ payload }) =>
        paginate(
          "mailboxes.list",
          payload,
          {
            key: (mailbox) => [mailbox.email ?? "", mailbox.id],
            order: ["asc", "asc"],
          },
          (api) => api.mailSettings.mailboxes()
        )
      )
      .handle("senders", ({ payload }) =>
        delegate((api) => api.compose.senders({ urlParams: payload }))
      )
);

export const PublicDraftingLive = HttpApiBuilder.group(
  PublicApi,
  "drafting",
  (handlers) =>
    handlers
      .handle("get", () => delegate((api) => api.drafts.settings()))
      .handle("update", ({ payload }) =>
        delegate((api) => api.drafts.updateSettings({ payload }))
      )
);
