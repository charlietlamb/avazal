import type { ThreadRow } from "@avazal/schema/mail/ai";
import type { ThreadKey } from "@avazal/schema/mail/api/inbox";
import { PublicApi } from "@avazal/schema/public/public-api";
import { HttpApiBuilder } from "@effect/platform";
import { Effect } from "effect";
import { delegate, delegateWith } from "../delegate";
import { type Key, openPage, paginate, timeOf } from "../page";

const threadKey = (row: ThreadRow): Key => [timeOf(row.lastMessageAt), row.id];
const afterThread = (key: Key | undefined): ThreadKey | undefined =>
  key === undefined
    ? undefined
    : { lastMessageAt: new Date(Number(key[0])), id: String(key[1]) };

export const PublicThreadsLive = HttpApiBuilder.group(
  PublicApi,
  "threads",
  (handlers) =>
    handlers
      .handle("list", ({ payload }) =>
        Effect.gen(function* () {
          const pager = yield* openPage("threads.list", payload);
          return yield* delegateWith(
            (api) =>
              api.inbox.threads({
                urlParams: {
                  tab: payload.tab ?? "all",
                  folder: payload.folder,
                  limit: pager.limit + 1,
                  after: afterThread(pager.after),
                },
              }),
            (inbox) => pager.page(inbox.threads, threadKey)
          );
        })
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
      .handle("save_draft", ({ payload: { draftId, ...edit } }) =>
        delegate((api) => api.drafts.edit({ path: { draftId }, payload: edit }))
      )
      .handle("discard_draft", ({ payload }) =>
        delegate((api) => api.drafts.discard({ path: payload }))
      )
      .handle("keep_draft", ({ payload }) =>
        delegate((api) => api.drafts.keep({ path: payload }))
      )
      .handle("reply", ({ payload: { threadId, ...reply } }) =>
        delegate((api) =>
          api.drafts.reply({ path: { threadId }, payload: reply })
        )
      )
      .handle("forward", ({ payload: { messageId, ...forward } }) =>
        delegate((api) =>
          api.compose
            .forward({ path: { messageId }, payload: forward })
            .pipe(
              Effect.flatMap((prefill) =>
                api.compose.create({ payload: prefill })
              )
            )
        )
      )
);

export const PublicDraftsLive = HttpApiBuilder.group(
  PublicApi,
  "drafts",
  (handlers) =>
    handlers
      .handle("list", ({ payload }) =>
        paginate(
          "drafts.list",
          payload,
          {
            key: (draft) => [timeOf(draft.updatedAt), draft.id],
            order: ["desc", "asc"],
          },
          (api) => api.compose.list()
        )
      )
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
      .handle("delete", ({ payload }) =>
        delegate((api) =>
          api.compose.remove({ path: { composeId: payload.draftId } })
        )
      )
      .handle("send", ({ payload: { draftId, ...options } }) =>
        delegate((api) =>
          api.compose.send({ path: { composeId: draftId }, payload: options })
        )
      )
);
