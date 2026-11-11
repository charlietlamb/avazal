import { PublicApi } from "@avazal/schema/public/public-api";
import { HttpApiBuilder } from "@effect/platform";
import { delegate } from "../delegate";

export const PublicThreadsLive = HttpApiBuilder.group(
  PublicApi,
  "threads",
  (handlers) =>
    handlers
      .handle("list", ({ payload }) =>
        delegate((api) =>
          api.inbox.threads({
            urlParams: {
              ...payload,
              tab: payload.tab ?? "all",
              limit: payload.limit ?? 50,
            },
          })
        )
      )
      .handle("get", ({ payload }) =>
        delegate((api) => api.inbox.thread({ path: payload }))
      )
      .handle("update", ({ payload: { threadId, action } }) =>
        delegate((api) =>
          api.inbox.act({ path: { threadId }, payload: { action } })
        )
      )
      .handle("draft_reply", ({ payload }) =>
        delegate((api) => api.drafts.request({ path: payload }))
      )
      .handle("reply", ({ payload: { threadId, ...reply } }) =>
        delegate((api) =>
          api.drafts.reply({ path: { threadId }, payload: reply })
        )
      )
);

export const PublicDraftsLive = HttpApiBuilder.group(
  PublicApi,
  "drafts",
  (handlers) =>
    handlers
      .handle("list", () => delegate((api) => api.compose.list()))
      .handle("get", ({ payload }) =>
        delegate((api) =>
          api.compose.get({ path: { composeId: payload.draftId } })
        )
      )
      .handle("create", ({ payload }) =>
        delegate((api) => api.compose.create({ payload }))
      )
      .handle("update", ({ payload: { draftId, ...fields } }) =>
        delegate((api) =>
          api.compose.save({ path: { composeId: draftId }, payload: fields })
        )
      )
      .handle("send", ({ payload: { draftId, ...options } }) =>
        delegate((api) =>
          api.compose.send({ path: { composeId: draftId }, payload: options })
        )
      )
);

export const PublicLabelsLive = HttpApiBuilder.group(
  PublicApi,
  "labels",
  (handlers) =>
    handlers.handle("list", () => delegate((api) => api.labels.list()))
);
