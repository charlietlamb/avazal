import { taskFieldOf } from "@avazal/chat/domain/tasks/todo-field";
import { TodoActivity } from "@avazal/chat/repositories/tasks/todo-activity";
import { TodoFields } from "@avazal/chat/repositories/tasks/todo-fields";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { CurrentMember } from "@avazal/schema/principal";
import { todoFieldIdOf } from "@avazal/schema/tasks/todo-fields";
import { HttpApiBuilder } from "@effect/platform";
import { Effect } from "effect";
import { answered } from "./chat-errors";
import { answerForMember } from "./member-answer";
import { makeSlackFieldSync } from "./slack-field-sync";
import { makeTodoAgents } from "./todo-agents";
import { type ListPath, makeTodoLists } from "./todo-lists";

const answer = answerForMember("ChatListFieldsApi");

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
          return answer("updateField", path, (member) =>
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
          );
        })
        .handle("deleteField", ({ path }) => {
          const id = todoFieldIdOf(path.fieldId);
          return answer("deleteField", path, (member) =>
            id === undefined
              ? slack.remove(member, path, path.fieldId)
              : Effect.flatMap(lists.list(member, path), ({ actor, key }) =>
                  fields.remove(key, actor, id)
                )
          );
        })
        .handle("syncFieldToSlack", ({ path, payload }) =>
          answer("syncFieldToSlack", path, (member) =>
            slack.convert(member, path, path.fieldId, payload.columnId)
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
          answer("pickAgent", path, (member) =>
            agents.pick(member, path, payload)
          )
        )
        .handle("todoActivity", ({ path, urlParams }) =>
          answer("todoActivity", path, (member) =>
            Effect.flatMap(lists.item(member, path), (found) =>
              activity.page(
                found.key.organizationId,
                found.workItemId,
                urlParams.cursor
              )
            )
          )
        )
        .handle("agentHeartbeat", ({ path }) =>
          answer("agentHeartbeat", path, (member) => agents.touch(member, path))
        );
    })
);
