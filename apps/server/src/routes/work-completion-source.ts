import { Membership } from "@avazal/auth/membership/membership";
import { ChatSurfaces } from "@avazal/chat-sync/services/surfaces/chat-surfaces";
import { WriteNotFound } from "@avazal/chat-sync/services/writes/write-context";
import { Database } from "@avazal/db/client";
import { OrganizationId, UserId } from "@avazal/schema/principal";
import {
  fieldWithRole,
  type Task,
  type TaskSource,
} from "@avazal/schema/tasks/tasks";
import { Effect, Option } from "effect";
import type { CompletionRow } from "./work-completion-store";
import { readWorkItemSource } from "./work-item-source";
import { workItemsStore } from "./work-items-store";

export const completionField = (source: TaskSource) => {
  const field = fieldWithRole(source.fields, "done");
  return field?.editable && field.type._tag === "Checkbox"
    ? field.id
    : undefined;
};

export const completedAtSource = (task: Task, fieldId: string) => {
  const value = task.values[fieldId];
  return value?._tag === "Checkbox" && value.checked;
};

type SourceActor = Pick<
  CompletionRow,
  "actorId" | "organizationId" | "workItemId" | "conversationId"
>;

export const makeWorkCompletionSource = Effect.gen(function* () {
  const db = yield* Database;
  const members = yield* Membership;
  const surfaces = yield* ChatSurfaces;
  const items = workItemsStore(db);
  const read = (target: SourceActor) =>
    Effect.gen(function* () {
      const actor = yield* members.lookup(
        UserId.make(target.actorId),
        OrganizationId.make(target.organizationId)
      );
      if (Option.isNone(actor)) {
        return yield* new WriteNotFound();
      }
      const context = yield* readWorkItemSource(
        items,
        surfaces,
        actor.value,
        target.workItemId,
        target.conversationId
      );
      return { actor: actor.value, ...context };
    }).pipe(Effect.withSpan("WorkCompletionSource.read"));

  const update = (
    op: CompletionRow,
    context: Effect.Effect.Success<ReturnType<typeof read>>
  ) =>
    surfaces
      .updateTask(
        context.actor,
        op.conversationId,
        context.source.ref.fileId,
        context.task.id,
        {
          fieldId: op.fieldId,
          value: { _tag: "Checkbox", checked: op.desired },
        }
      )
      .pipe(Effect.withSpan("WorkCompletionSource.update"));

  return { read, update };
});
