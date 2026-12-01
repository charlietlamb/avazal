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
import { openPage } from "../page";
import { publicTrigger } from "../automations/trigger-view";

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
          ({ payload }) =>
            gated(
              Effect.gen(function* () {
                const member = yield* CurrentMember;
                const pager = yield* openPage("triggers.list", payload);
                const items = yield* (yield* Triggers).list(member);
                const page = pager.slice(items, {
                  key: ({ id }) => [id],
                  order: ["asc"],
                });
                return { ...page, items: page.items.map(publicTrigger) };
              })
            ).pipe(Effect.withSpan("PublicTriggers.list"))
        )
        .handle(
          "get",
          withTriggers("get", (triggers, member, { id }) =>
            Effect.map(triggers.get(member, id), publicTrigger)
          )
        )
        .handle(
          "describe",
          withTriggers("describe", (triggers, member, input) =>
            triggers.describe(member, input)
          )
        )
        .handle(
          "create",
          withTriggers("create", (triggers, member, draft) =>
            Effect.map(triggers.create(member, draft), publicTrigger)
          )
        )
        .handle(
          "update",
          withTriggers("update", (triggers, member, { id, draft, enabled }) =>
            Effect.gen(function* () {
              const updated =
                draft === undefined
                  ? undefined
                  : yield* triggers.update(member, id, draft);
              const toggled =
                enabled === undefined
                  ? undefined
                  : yield* triggers.toggle(member, id, enabled);
              return publicTrigger(
                toggled ?? updated ?? (yield* triggers.get(member, id))
              );
            })
          )
        )
        .handle(
          "delete",
          withTriggers("delete", (triggers, member, { id }) =>
            Effect.as(triggers.remove(member, id), {})
          )
        )
        .handle("run", ({ payload }) =>
          gated(
            Effect.gen(function* () {
              const member = yield* CurrentMember;
              return yield* (yield* TriggerTry).runNow(member, payload.id);
            })
          ).pipe(Effect.withSpan("PublicTriggers.run"))
        );
    })
).pipe(Layer.provide(WorkspaceFeaturesLive));
