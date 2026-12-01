import type {
  Origin,
  StoredReceipt,
} from "@avazal/ambient/repositories/receipt-store";
import type {
  AmbientEffectsShape,
  TaskUpdateInput,
} from "@avazal/ambient/services/ambient-effects";
import {
  type BudgetExceeded,
  EffectRejected,
} from "@avazal/schema/ambient/effects";
import type { Member } from "@avazal/schema/principal";
import type { AppliedEffect } from "@avazal/schema/public/applied-effect";
import { parseTarget, type Target } from "@avazal/schema/public/ids";
import type { LinkCreateRequest } from "@avazal/schema/public/links";
import type { NotificationCreate } from "@avazal/schema/public/notifications";
import type { TaskCreateRequest } from "@avazal/schema/public/tasks";
import { Effect, Option } from "effect";
import { objectRefOf } from "../public/links/object-ref";

type Rejected = EffectRejected | BudgetExceeded;

type Apply<I, E> = (
  member: Member,
  input: I,
  origin: Origin
) => Effect.Effect<AppliedEffect, E>;

export interface AmbientTool<I, E> {
  readonly apply: (effects: AmbientEffectsShape) => Apply<I, E>;
  readonly name: string;
}

const tool = <I, E extends Rejected>(
  name: string,
  pick: (
    effects: AmbientEffectsShape
  ) => (
    member: Member,
    input: I,
    origin: Origin
  ) => Effect.Effect<StoredReceipt, E>
): AmbientTool<I, E> => ({
  name,
  apply: (effects) => (member, input, origin) =>
    Effect.map(
      pick(effects)(member, input, origin),
      (receipt): AppliedEffect => ({
        target: receipt.target,
        undo: { tool: name, ref: receipt.id },
      })
    ),
});

const rejected = (message: string) => new EffectRejected({ message });

const targetOf = <const T extends Target["_tag"]>(
  id: string,
  tag: T,
  what: string
) =>
  Option.filter(
    parseTarget(id),
    (target): target is Extract<Target, { _tag: T }> => target._tag === tag
  ).pipe(Effect.mapError(() => rejected(`${id} isn't ${what}.`)));

export const tasksCreate = tool(
  "tasks_create",
  (effects) =>
    (
      member,
      {
        list,
        title,
        about,
      }: Pick<TaskCreateRequest, "list" | "title" | "about">,
      origin
    ) =>
      Effect.gen(function* () {
        const target = yield* targetOf(list, "ChatFile", "a Slack List");
        const message =
          about === undefined
            ? undefined
            : yield* targetOf(about, "ChatMessage", "a chat message");
        return yield* effects.createTask(
          member,
          {
            conversationId: target.conversationId,
            listId: target.fileId,
            title,
            ...(message === undefined ? {} : { messageId: message.messageId }),
          },
          origin
        );
      })
);

export const tasksUpdate = tool(
  "tasks_update",
  (effects) => (member, input: TaskUpdateInput, origin) =>
    effects.updateTask(member, input, origin)
);

export const notificationsCreate = tool(
  "notifications_create",
  (effects) =>
    (
      member,
      { message, at, template, who, triggerId }: NotificationCreate,
      origin
    ) =>
      Effect.gen(function* () {
        const { conversationId, messageId } = yield* targetOf(
          message,
          "ChatMessage",
          "a chat message"
        );
        const ref = { conversationId, messageId };
        if (at !== undefined) {
          return yield* effects.remind(
            member,
            { ...ref, at, ...(who === undefined ? {} : { who }) },
            origin
          );
        }
        if (who === undefined || template === undefined) {
          return yield* rejected("A notice needs who and template.");
        }
        return yield* effects.notify(
          member,
          {
            ...ref,
            who,
            template,
            ...(triggerId === undefined ? {} : { triggerId }),
          },
          origin
        );
      })
);

export const linksCreate = tool(
  "links_create",
  (effects) =>
    (member, { from, to, kind }: LinkCreateRequest, origin) =>
      Effect.gen(function* () {
        if (to === undefined) {
          return yield* rejected("Pass to: the object to link to.");
        }
        return yield* effects.link(
          member,
          {
            from: yield* objectRefOf(from),
            to: yield* objectRefOf(to),
            kind: kind ?? "about",
          },
          origin
        );
      })
);

export const AMBIENT_TOOLS: ReadonlySet<string> = new Set(
  [tasksCreate, tasksUpdate, notificationsCreate, linksCreate].map(
    ({ name }) => name
  )
);
