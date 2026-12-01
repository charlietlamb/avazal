import type {
  Origin,
  StoredReceipt,
} from "@avazal/ambient/repositories/receipt-store";
import type { AmbientEffectsShape } from "@avazal/ambient/services/ambient-effects";
import {
  type BudgetExceeded,
  EffectRejected,
} from "@avazal/schema/ambient/effects";
import type { Member } from "@avazal/schema/principal";
import type { AppliedEffect } from "@avazal/schema/public/applied-effect";
import { parseTarget, type Target } from "@avazal/schema/public/ids";
import { LinkCreateRequest } from "@avazal/schema/public/links";
import { NotificationCreate } from "@avazal/schema/public/notifications";
import { TaskCreateRequest } from "@avazal/schema/public/tasks";
import { Effect, Option, type ParseResult, Schema } from "effect";
import { objectRefOf } from "../public/links/object-ref";

type Apply<I, E> = (
  member: Member,
  input: I,
  origin: Origin
) => Effect.Effect<AppliedEffect, E>;

type Rejected = EffectRejected | BudgetExceeded;

export interface AmbientTool<I, E> {
  readonly apply: (effects: AmbientEffectsShape) => Apply<I, E>;
  readonly decoded: (
    effects: AmbientEffectsShape
  ) => Apply<unknown, E | ParseResult.ParseError>;
  readonly name: string;
}

const tool = <I, IE, E extends Rejected>(
  name: string,
  input: Schema.Schema<I, IE>,
  pick: (
    effects: AmbientEffectsShape
  ) => (
    member: Member,
    input: I,
    origin: Origin
  ) => Effect.Effect<StoredReceipt, E>
): AmbientTool<I, E> => {
  const applied =
    (effects: AmbientEffectsShape): Apply<I, E> =>
    (member, value, origin) =>
      Effect.map(
        pick(effects)(member, value, origin),
        (receipt): AppliedEffect => ({
          target: receipt.target,
          undo: { tool: name, ref: receipt.id },
        })
      );
  return {
    name,
    apply: applied,
    decoded: (effects) => (member, raw, origin) =>
      Effect.flatMap(Schema.decodeUnknown(input)(raw), (value) =>
        applied(effects)(member, value, origin)
      ),
  };
};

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
  TaskCreateRequest,
  (effects) =>
    (member, { list, title, about }, origin) =>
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

export const notificationsCreate = tool(
  "notifications_create",
  NotificationCreate,
  (effects) =>
    (member, { message, at, template, who, triggerId }, origin) =>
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
  LinkCreateRequest,
  (effects) =>
    (member, { from, to, kind }, origin) =>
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

export const AMBIENT_TOOLS: ReadonlyMap<
  string,
  AmbientTool<unknown, Rejected>["decoded"]
> = new Map(
  [tasksCreate, notificationsCreate, linksCreate].map(({ name, decoded }) => [
    name,
    decoded,
  ])
);
