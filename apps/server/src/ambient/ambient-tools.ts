import type {
  Origin,
  StoredReceipt,
} from "@avazal/ambient/repositories/receipt-store";
import type { AmbientEffectsShape } from "@avazal/ambient/services/ambient-effects";
import type {
  BudgetExceeded,
  EffectRejected,
} from "@avazal/schema/ambient/effects";
import type { Member } from "@avazal/schema/principal";
import {
  type AppliedEffect,
  LinkAddInput,
  NoticeSendInput,
  ReminderSetInput,
  TaskCreateInput,
} from "@avazal/schema/public/ambient";
import { Effect, type ParseResult, Schema } from "effect";

type Apply<I, E> = (
  member: Member,
  input: I,
  origin: Origin
) => Effect.Effect<AppliedEffect, E>;

export interface AmbientTool<I, E> {
  readonly apply: (effects: AmbientEffectsShape) => Apply<I, E>;
  readonly decoded: (
    effects: AmbientEffectsShape
  ) => Apply<unknown, E | ParseResult.ParseError>;
  readonly name: string;
}

const tool = <I, IE, E extends EffectRejected | BudgetExceeded>(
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

export const tasksCreate = tool(
  "tasks_create",
  TaskCreateInput,
  (effects) => effects.createTask
);
export const remindersSet = tool(
  "reminders_set",
  ReminderSetInput,
  (effects) => effects.remind
);
export const noticesSend = tool(
  "notices_send",
  NoticeSendInput,
  (effects) => effects.notify
);
export const linksAdd = tool(
  "links_add",
  LinkAddInput,
  (effects) => effects.link
);

export const AMBIENT_TOOLS: ReadonlyMap<
  string,
  AmbientTool<unknown, EffectRejected | BudgetExceeded>["decoded"]
> = new Map(
  [tasksCreate, remindersSet, noticesSend, linksAdd].map(
    ({ name, decoded }) => [name, decoded]
  )
);
