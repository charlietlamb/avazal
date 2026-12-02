import type { PublicList } from "@avazal/schema/public/lists";
import { PublicApi } from "@avazal/schema/public/public-api";
import { TODO_PROGRESS_LABELS } from "@avazal/schema/tasks/todo-progress";
import { HttpApiBuilder } from "@effect/platform";
import { Effect } from "effect";
import { openPage } from "../page";
import { expectTarget } from "../target";
import type { ListInfo } from "../tasks/model";
import { listOf, providerFor, providers } from "../tasks/provider";
import { orElseRelayed, relayed } from "../tasks/relay";
import { createSlackList } from "../tasks/slack";

const summary = ({ id, url, source, title }: ListInfo): PublicList => ({
  id,
  url,
  source,
  title,
});

const detail = (info: ListInfo): PublicList => ({
  ...summary(info),
  fields: info.fields,
  ...(info.progressEditable === true
    ? { progressStatuses: [...Object.values(TODO_PROGRESS_LABELS), "Open"] }
    : {}),
  members: info.members,
});

export const PublicListsLive = HttpApiBuilder.group(
  PublicApi,
  "lists",
  (handlers) =>
    handlers
      .handle("list", ({ payload }) =>
        Effect.gen(function* () {
          const pager = yield* openPage("lists.list", payload);
          const wanted =
            payload.source === undefined
              ? providers
              : [providerFor(payload.source)];
          const lists = yield* Effect.forEach(wanted, (provider) =>
            payload.source === undefined
              ? orElseRelayed(provider.lists(payload), [])
              : provider.lists(payload)
          );
          return pager.slice(lists.flat().map(summary), {
            key: ({ title, id }) => [title, id],
            order: ["asc", "asc"],
          });
        }).pipe(relayed)
      )
      .handle("get", ({ payload }) =>
        Effect.gen(function* () {
          const { handle } = yield* listOf(payload.id);
          return detail(yield* handle.info);
        }).pipe(relayed)
      )
      .handle("create", ({ payload }) =>
        Effect.gen(function* () {
          const { conversationId } = yield* expectTarget(
            payload.conversation,
            ["Conversation"],
            "a channel or DM from conversations_list"
          );
          return detail(
            yield* createSlackList(
              conversationId,
              payload.title,
              payload.fields
            )
          );
        }).pipe(relayed)
      )
);
