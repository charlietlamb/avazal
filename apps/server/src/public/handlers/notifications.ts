import type { Origin } from "@avazal/ambient/repositories/receipt-store";
import {
  AmbientEffects,
  type AmbientEffectsShape,
} from "@avazal/ambient/services/ambient-effects";
import {
  type ChatMessageRef,
  EffectRejected,
} from "@avazal/schema/ambient/effects";
import { CurrentMember, type Member } from "@avazal/schema/principal";
import type { AppliedEffect } from "@avazal/schema/public/applied-effect";
import type { NotificationCreate } from "@avazal/schema/public/notifications";
import { PublicApi } from "@avazal/schema/public/public-api";
import { HttpApiBuilder } from "@effect/platform";
import { Effect } from "effect";
import { askRefOf } from "../automations/ask-ids";
import { originOf } from "../automations/effect-origin";

const UNDO_TOOL = "notifications_create";

const dispatch = (
  effects: AmbientEffectsShape,
  member: Member,
  ref: ChatMessageRef,
  { at, template, who, triggerId }: NotificationCreate,
  origin: Origin
) => {
  if (at !== undefined) {
    return effects.remind(
      member,
      { ...ref, at, ...(who === undefined ? {} : { who }) },
      origin
    );
  }
  if (who === undefined || template === undefined) {
    return Effect.fail(
      new EffectRejected({ message: "A notice needs who and template." })
    );
  }
  return effects.notify(
    member,
    {
      ...ref,
      who,
      template,
      ...(triggerId === undefined ? {} : { triggerId }),
    },
    origin
  );
};

export const PublicNotificationsLive = HttpApiBuilder.group(
  PublicApi,
  "notifications",
  (handlers) =>
    handlers.handle("create", ({ payload }) =>
      Effect.gen(function* () {
        const member = yield* CurrentMember;
        const ref = yield* askRefOf(payload.message);
        const receipt = yield* dispatch(
          yield* AmbientEffects,
          member,
          ref,
          payload,
          yield* originOf(member)
        );
        return {
          target: receipt.target,
          undo: { tool: UNDO_TOOL, ref: receipt.id },
        } satisfies AppliedEffect;
      }).pipe(Effect.withSpan("PublicNotifications.create"))
    )
);
