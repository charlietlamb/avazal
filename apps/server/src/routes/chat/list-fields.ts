import { taskFieldOf } from "@avazal/chat/domain/tasks/todo-field";
import { TodoActivity } from "@avazal/chat/repositories/tasks/todo-activity";
import { TodoFields } from "@avazal/chat/repositories/tasks/todo-fields";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { CurrentMember } from "@avazal/schema/principal";
import { todoFieldIdOf } from "@avazal/schema/tasks/todo-fields";
import { HttpApiBuilder } from "@effect/platform";
import { Effect } from "effect";
import { answered } from "./chat-errors";
import { makeSlackFieldSync } from "./slack-field-sync";
import { makeTodoAgents } from "./todo-agents";
import { type ListPath, makeTodoLists } from "./todo-lists";

export const ChatListFieldsApiLive = HttpApiBuilder.group(
  AvazalApi,
  "chatListFields",
  (handlers) =>
    Effect.gen(function* () {
      const lists = yield* makeTodoLists;
      const agents = yield* makeTodoAgents;
      const slack = yield* makeSlackFieldSync;
      const fields = yield* TodoFields;
      const activity = yield* TodoActivity;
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
            Effect.flatMap(({ member, actor, key, source }) =>
              Effect.map(
                fields.create(key, member.userId, payload, source.fields),
                (field) => taskFieldOf(field, actor)
              )
            ),
            answered("ChatListFieldsApi.createField"),
            Effect.annotateLogs(path)
          )
        )
        .handle("updateField", ({ path, payload }) => {
          const id = todoFieldIdOf(path.fieldId);
          return Effect.flatMap(CurrentMember, (member) =>
            id === undefined
              ? slack.rename(member, path, path.fieldId, payload)
              : Effect.flatMap(
                  lists.list(member, path),
                  ({ actor, key, source }) =>
                    Effect.map(
                      fields.update(key, actor, id, payload, source.fields),
                      (field) => taskFieldOf(field, actor)
                    )
                )
          ).pipe(
            answered("ChatListFieldsApi.updateField"),
            Effect.annotateLogs(path)
          );
        })
        .handle("deleteField", ({ path }) => {
          const id = todoFieldIdOf(path.fieldId);
          return Effect.flatMap(CurrentMember, (member) =>
            id === undefined
              ? slack.remove(member, path, path.fieldId)
              : Effect.flatMap(lists.list(member, path), ({ actor, key }) =>
                  fields.remove(key, actor, id)
                )
          ).pipe(
            answered("ChatListFieldsApi.deleteField"),
            Effect.annotateLogs(path)
          );
        })
        .handle("syncFieldToSlack", ({ path, payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            slack.convert(member, path, path.fieldId, payload.columnId)
          ).pipe(
            answered("ChatListFieldsApi.syncFieldToSlack"),
            Effect.annotateLogs(path)
          )
        )
        .handle("setFieldViews", ({ path, payload }) =>
          inList(path).pipe(
            Effect.flatMap(({ actor, key }) =>
              Effect.map(
                fields.setViews(key, path.fieldId, payload.views),
                (field) => taskFieldOf(field, actor)
              )
            ),
            answered("ChatListFieldsApi.setFieldViews"),
            Effect.annotateLogs(path)
          )
        )
        .handle("pickAgent", ({ path, payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            agents.pick(member, path, payload)
          ).pipe(
            answered("ChatListFieldsApi.pickAgent"),
            Effect.annotateLogs(path)
          )
        )
        .handle("todoActivity", ({ path, urlParams }) =>
          Effect.flatMap(CurrentMember, (member) =>
            Effect.flatMap(lists.item(member, path), (found) =>
              activity.page(
                found.key.organizationId,
                found.workItemId,
                urlParams.cursor
              )
            )
          ).pipe(
            answered("ChatListFieldsApi.todoActivity"),
            Effect.annotateLogs(path)
          )
        )
        .handle("agentHeartbeat", ({ path }) =>
          Effect.flatMap(CurrentMember, (member) =>
            agents.touch(member, path)
          ).pipe(
            answered("ChatListFieldsApi.agentHeartbeat"),
            Effect.annotateLogs(path)
          )
        );
    })
);
