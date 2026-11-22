import { Triggers } from "@avazal/ambient/services/triggers";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { CurrentMember } from "@avazal/schema/principal";
import { HttpApiBuilder } from "@effect/platform";
import { Effect } from "effect";

export const TriggersApiLive = HttpApiBuilder.group(
  AvazalApi,
  "triggers",
  (handlers) =>
    Effect.gen(function* () {
      const triggers = yield* Triggers;

      return handlers
        .handle("list", () =>
          Effect.flatMap(CurrentMember, triggers.list).pipe(
            Effect.withSpan("TriggersApi.list")
          )
        )
        .handle("create", ({ payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            triggers.create(member, payload)
          ).pipe(Effect.withSpan("TriggersApi.create"))
        )
        .handle("update", ({ path, payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            triggers.update(member, path.triggerId, payload)
          ).pipe(Effect.withSpan("TriggersApi.update"))
        )
        .handle("toggle", ({ path, payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            triggers.toggle(member, path.triggerId, payload.enabled)
          ).pipe(Effect.withSpan("TriggersApi.toggle"))
        )
        .handle("reconnect", ({ path, payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            triggers.reconnect(member, path.triggerId, payload)
          ).pipe(Effect.withSpan("TriggersApi.reconnect"))
        )
        .handle("remove", ({ path }) =>
          Effect.flatMap(CurrentMember, (member) =>
            triggers.remove(member, path.triggerId)
          ).pipe(Effect.withSpan("TriggersApi.remove"))
        );
    })
);
