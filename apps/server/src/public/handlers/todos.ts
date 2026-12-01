import type { ChatRejected } from "@avazal/schema/chat/api/chat";
import type { AssignedTodo } from "@avazal/schema/chat/surfaces";
import { PublicApi } from "@avazal/schema/public/public-api";
import type { ListItemRef } from "@avazal/schema/public/surfaces";
import type { TaskField, TaskValueUpdate } from "@avazal/schema/tasks/tasks";
import { HttpApiBuilder, HttpServerResponse } from "@effect/platform";
import { Effect, type Either } from "effect";
import { delegate } from "../delegate";
import { paginate, timeOf } from "../page";
import { assigneeUpdate, doneUpdate } from "../todo-fields";

const setField = (
  { itemId, ...list }: typeof ListItemRef.Type,
  updateFor: (
    fields: readonly TaskField[]
  ) => Either.Either<TaskValueUpdate, ChatRejected>
) =>
  Effect.gen(function* () {
    const source = yield* delegate((api) =>
      api.chatSurfaces.tasks({ path: list })
    );
    if (HttpServerResponse.isServerResponse(source)) {
      return source;
    }
    const update = yield* updateFor(source.fields);
    return yield* delegate((api) =>
      api.chatSurfaces.updateTask({
        path: { ...list, itemId },
        payload: update,
      })
    );
  }).pipe(Effect.annotateLogs({ ...list, itemId }));

export const PublicTodosLive = HttpApiBuilder.group(
  PublicApi,
  "todos",
  (handlers) =>
    handlers
      .handle("mine", ({ payload }) =>
        paginate(
          "todos.mine",
          payload,
          {
            key: (todo: AssignedTodo) => [
              timeOf(todo.updatedAt),
              todo.fileId,
              todo.itemId,
            ],
            order: ["desc", "asc", "asc"],
          },
          (api) =>
            api.chatSurfaces
              .todos({ path: { workspaceId: payload.workspaceId } })
              .pipe(
                Effect.map(({ todos }) =>
                  payload.includeDone === true
                    ? todos
                    : todos.filter((todo) => !todo.done)
                )
              )
        )
      )
      .handle("complete", ({ payload: { done, ...item } }) =>
        setField(item, (fields) => doneUpdate(fields, done))
      )
      .handle("assign", ({ payload: { memberIds, ...item } }) =>
        setField(item, (fields) => assigneeUpdate(fields, memberIds))
      )
);
