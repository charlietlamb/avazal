import { AmbientEffects } from "@avazal/ambient/services/ambient-effects";
import { EffectRejected } from "@avazal/schema/ambient/effects";
import { CurrentMember } from "@avazal/schema/principal";
import type { AppliedEffect } from "@avazal/schema/public/applied-effect";
import { PublicApi } from "@avazal/schema/public/public-api";
import { HttpApiBuilder } from "@effect/platform";
import { Effect } from "effect";
import { askRefOf } from "../automations/ask-ids";
import { originOf } from "../automations/effect-origin";

const UNDO_TOOL = "notifications_create";

export const PublicNotificationsLive = HttpApiBuilder.group(
  PublicApi,
  "notifications",
  (handlers) =>
    handlers.handle("create", ({ payload }) =>
      Effect.gen(function* () {
        const member = yield* CurrentMember;
        const effects = yield* AmbientEffects;
        const origin = yield* originOf(member);
        const ref = yield* askRefOf(payload.message);
        const { at, template, who, triggerId } = payload;
        const receipt = yield* at === undefined
          ? who === undefined || template === undefined
            ? Effect.fail(
                new EffectRejected({
                  message: "A notice needs who and template.",
                })
              )
            : effects.notify(
                member,
                {
                  ...ref,
                  who,
                  template,
                  ...(triggerId === undefined ? {} : { triggerId }),
                },
                origin
              )
          : effects.remind(
              member,
              { ...ref, at, ...(who === undefined ? {} : { who }) },
              origin
            );
        return {
          target: receipt.target,
          undo: { tool: UNDO_TOOL, ref: receipt.id },
        } satisfies AppliedEffect;
      }).pipe(Effect.withSpan("PublicNotifications.create"))
    )
);
