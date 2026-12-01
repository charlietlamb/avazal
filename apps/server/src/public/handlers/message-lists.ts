import { PublicApi } from "@avazal/schema/public/public-api";
import { HttpApiBuilder } from "@effect/platform";
import { Effect } from "effect";
import { delegate } from "../delegate";
import { withMarkdown } from "../message-context";
import { paginate, paginateFrom, timeOf } from "../page";

const MOST_THREADS = 500;

export const PublicMessageListsLive = HttpApiBuilder.group(
  PublicApi,
  "messageLists",
  (handlers) =>
    handlers
      .handle("drafts", ({ payload }) =>
        paginate(
          "messages.drafts",
          payload,
          {
            key: (draft) => [
              timeOf(draft.updatedAt),
              draft.conversationId,
              draft.threadRootId ?? "",
            ],
            order: ["desc", "asc", "asc"],
          },
          (api) =>
            api.chatSaved
              .drafts({ urlParams: { workspaceId: payload.workspaceId } })
              .pipe(Effect.map(({ drafts }) => drafts))
        )
      )
      .handle("discard_draft", ({ payload }) =>
        delegate((api) => api.chatSaved.deleteDraft({ urlParams: payload }))
      )
      .handle("scheduled", ({ payload }) =>
        paginate(
          "messages.scheduled",
          payload,
          {
            key: (message) => [timeOf(message.sendAt), message.id],
            order: ["asc", "asc"],
          },
          (api) =>
            api.chatWrite.scheduled({
              path: { workspaceId: payload.workspaceId },
            })
        )
      )
      .handle("sent", ({ payload }) =>
        paginateFrom(
          "messages.sent",
          payload,
          (api) =>
            api.chatSurfaces.sent({
              path: { workspaceId: payload.workspaceId },
            }),
          ({ messages, members }) => [
            messages.map(withMarkdown(members)),
            { members },
          ]
        )
      )
      .handle("threads", ({ payload }) =>
        paginateFrom(
          "messages.threads",
          payload,
          (api) =>
            api.chatRead.threads({
              urlParams: {
                workspaceId: payload.workspaceId,
                limit: MOST_THREADS,
              },
            }),
          ({ threads, conversations }) => [
            threads.map((thread) => {
              const markdown = withMarkdown(thread.members);
              return {
                ...thread,
                root: markdown(thread.root),
                replies: thread.replies.map(markdown),
              };
            }),
            { conversations },
          ]
        )
      )
);
