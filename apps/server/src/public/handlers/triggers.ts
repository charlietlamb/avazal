import { TriggerTry } from "@avazal/ambient/services/dispatch/trigger-try";
import {
  Triggers,
  type TriggersShape,
} from "@avazal/ambient/services/triggers";
import { CurrentMember, type Member } from "@avazal/schema/principal";
import { PublicApi } from "@avazal/schema/public/public-api";
import { HttpApiBuilder } from "@effect/platform";
import { Effect, Layer } from "effect";
import { makeFeatureGate } from "../../workspace-features/feature-gate";
import { WorkspaceFeaturesLive } from "../../workspace-features/workspace-features";

export const PublicTriggersLive = HttpApiBuilder.group(
  PublicApi,
  "triggers",
  (handlers) =>
    Effect.gen(function* () {
      const gated = yield* makeFeatureGate("triggers");
      const withTriggers =
        <P, A, E>(
          name: string,
          call: (
            triggers: TriggersShape,
            member: Member,
            payload: P
          ) => Effect.Effect<A, E>
        ) =>
        ({ payload }: { readonly payload: P }) =>
          gated(
            Effect.gen(function* () {
              const member = yield* CurrentMember;
              return yield* call(yield* Triggers, member, payload);
            })
          ).pipe(Effect.withSpan(`PublicTriggers.${name}`));
      return handlers
        .handle(
          "list",
          withTriggers("triggers_list", (triggers, member) =>
            Effect.map(triggers.list(member), (items) => ({
              items,
              nextCursor: null,
            }))
          )
        )
        .handle(
          "get",
          withTriggers("triggers_get", (triggers, member, { triggerId }) =>
            triggers.get(member, triggerId)
          )
        )
        .handle(
          "describe",
          withTriggers("triggers_describe", (triggers, member, input) =>
            triggers.describe(member, input)
          )
        )
        .handle(
          "create",
          withTriggers("triggers_create", (triggers, member, draft) =>
            triggers.create(member, draft)
          )
        )
        .handle(
          "pause",
          withTriggers("triggers_pause", (triggers, member, { triggerId }) =>
            triggers.pause(member, triggerId)
          )
        )
        .handle(
          "update",
          withTriggers(
            "triggers_update",
            (triggers, member, { triggerId, draft }) =>
              triggers.update(member, triggerId, draft)
          )
        )
        .handle(
          "remove",
          withTriggers("triggers_remove", (triggers, member, { triggerId }) =>
            Effect.as(triggers.remove(member, triggerId), {})
          )
        )
        .handle("run_now", ({ payload }) =>
          gated(
            Effect.gen(function* () {
              const member = yield* CurrentMember;
              return yield* (yield* TriggerTry).runNow(
                member,
                payload.triggerId
              );
            })
          ).pipe(Effect.withSpan("PublicTriggers.triggers_run_now"))
        )
        .handle(
          "set_enabled",
          withTriggers(
            "triggers_set_enabled",
            (triggers, member, { triggerId, enabled }) =>
              triggers.toggle(member, triggerId, enabled)
          )
        );
    })
).pipe(Layer.provide(WorkspaceFeaturesLive));
