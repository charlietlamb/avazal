import { AmbientEffects } from "@avazal/ambient/services/ambient-effects";
import { AmbientState } from "@avazal/ambient/services/ambient-state";
import { BrainLinks } from "@avazal/ambient/services/brain-links";
import { AmbientLabels } from "@avazal/ambient/services/labels";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { CurrentMember, type Member } from "@avazal/schema/principal";
import { HttpApiBuilder } from "@effect/platform";
import { Effect } from "effect";

export const AmbientApiLive = HttpApiBuilder.group(
  AvazalApi,
  "ambient",
  (handlers) =>
    Effect.gen(function* () {
      const labels = yield* AmbientLabels;
      const state = yield* AmbientState;
      const links = yield* BrainLinks;
      const effects = yield* AmbientEffects;

      const shadow = (member: Member) =>
        Effect.gen(function* () {
          const rows = yield* labels.shadow(member);
          const ambient = yield* state.messages(
            member,
            rows.map(({ message }) => message),
            "shadow"
          );
          return rows.map((row, index) => ({
            ...row,
            verdict: ambient[index]?.verdict ?? null,
            links: ambient[index]?.links ?? [],
          }));
        });

      return handlers
        .handle("labels", () =>
          Effect.flatMap(CurrentMember, shadow).pipe(
            Effect.withSpan("AmbientApi.labels")
          )
        )
        .handle("state", ({ payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            state.messages(member, payload.messages, "live")
          ).pipe(Effect.withSpan("AmbientApi.state"))
        )
        .handle("unlink", ({ path }) =>
          Effect.flatMap(CurrentMember, (member) =>
            links.unlink(member, path.linkId)
          ).pipe(Effect.withSpan("AmbientApi.unlink"))
        )
        .handle("undo", ({ path }) =>
          Effect.flatMap(CurrentMember, (member) =>
            effects.undo(member, path.receiptId)
          ).pipe(Effect.withSpan("AmbientApi.undo"))
        );
    })
);
