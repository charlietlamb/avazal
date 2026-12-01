import { taskFieldOf } from "@avazal/chat/domain/tasks/todo-field";
import { TodoFields } from "@avazal/chat/repositories/tasks/todo-fields";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { CurrentMember } from "@avazal/schema/principal";
import { HttpApiBuilder } from "@effect/platform";
import { Effect } from "effect";
import { answered } from "./chat-errors";
import { type ListPath, makeTodoLists } from "./todo-lists";

export const ChatListFieldsApiLive = HttpApiBuilder.group(
  AvazalApi,
  "chatListFields",
  (handlers) =>
    Effect.gen(function* () {
      const lists = yield* makeTodoLists;
      const fields = yield* TodoFields;
      const inList = (path: ListPath) =>
        Effect.flatMap(CurrentMember, (member) =>
          Effect.map(lists.list(member, path), (list) => ({
            member,
            ...list,
          }))
        );

      return handlers
        .handle("createField", ({ path, payload }) =>
          inList(path).pipe(
            Effect.flatMap(({ member, key, source }) =>
              fields.create(key, member.userId, payload, source.fields)
            ),
            Effect.map(taskFieldOf),
            answered("ChatListFieldsApi.createField"),
            Effect.annotateLogs(path)
          )
        )
        .handle("updateField", ({ path, payload }) =>
          inList(path).pipe(
            Effect.flatMap(({ member, key, source }) =>
              fields.update(
                key,
                member.userId,
                path.fieldId,
                payload,
                source.fields
              )
            ),
            Effect.map(taskFieldOf),
            answered("ChatListFieldsApi.updateField"),
            Effect.annotateLogs(path)
          )
        )
        .handle("deleteField", ({ path }) =>
          inList(path).pipe(
            Effect.flatMap(({ member, key }) =>
              fields.remove(key, member.userId, path.fieldId)
            ),
            answered("ChatListFieldsApi.deleteField"),
            Effect.annotateLogs(path)
          )
        )
        .handle("setFieldViews", ({ path, payload }) =>
          inList(path).pipe(
            Effect.flatMap(({ key }) =>
              fields.setViews(key, path.fieldId, payload.views)
            ),
            Effect.map(taskFieldOf),
            answered("ChatListFieldsApi.setFieldViews"),
            Effect.annotateLogs(path)
          )
        );
    })
);
