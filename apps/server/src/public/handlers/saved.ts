import { PublicApi } from "@avazal/schema/public/public-api";
import { HttpApiBuilder } from "@effect/platform";
import { Effect } from "effect";
import { delegate } from "../delegate";
import { withMarkdown } from "../message-context";
import { paginateFrom } from "../page";

const doneKey = (key: {
  readonly conversationId: string;
  readonly messageId: string;
}) => `${key.conversationId}:${key.messageId}`;

export const PublicLaterLive = HttpApiBuilder.group(
  PublicApi,
  "later",
  (handlers) =>
    handlers
      .handle("list", ({ payload }) =>
        paginateFrom(
          "later.list",
          payload,
          (api) =>
            api.chatSaved.later({
              urlParams: {
                workspaceId: payload.workspaceId,
                state: payload.state ?? "in_progress",
              },
            }),
          ({ items, counts, members }) => {
            const markdown = withMarkdown(members);
            return [
              items.map((item) => ({
                ...item,
                message: item.message === null ? null : markdown(item.message),
              })),
              { counts, members },
            ];
          }
        )
      )
      .handle("save", ({ payload }) =>
        delegate((api) =>
          api.chatSaved.saveLater({ payload: { ...payload, source: "avazal" } })
        )
      )
      .handle("remove", ({ payload }) =>
        delegate((api) => api.chatSaved.deleteLater({ urlParams: payload }))
      )
);

export const PublicActivityLive = HttpApiBuilder.group(
  PublicApi,
  "activity",
  (handlers) =>
    handlers
      .handle("list", ({ payload }) =>
        paginateFrom(
          "activity.list",
          payload,
          (api) =>
            Effect.all(
              [
                api.chatRead.activity({
                  urlParams: {
                    workspaceId: payload.workspaceId,
                    tab: payload.tab ?? "all",
                  },
                }),
                api.chatSaved.activityDone({
                  urlParams: { workspaceId: payload.workspaceId },
                }),
              ],
              { concurrency: "unbounded" }
            ),
          ([{ items, counts, conversations, members }, done]) => {
            const cleared = new Set(done.items.map(doneKey));
            const markdown = withMarkdown(members);
            return [
              items.map((item) => ({
                ...item,
                message: markdown(item.message),
                done: cleared.has(
                  doneKey({
                    conversationId: item.message.conversationId,
                    messageId: item.message.id,
                  })
                ),
              })),
              { counts, conversations, members },
            ];
          }
        )
      )
      .handle("done", ({ payload }) =>
        delegate((api) => api.chatSaved.markActivityDone({ payload }))
      )
      .handle("undone", ({ payload }) =>
        delegate((api) =>
          api.chatSaved.undoActivityDone({ urlParams: payload })
        )
      )
);
