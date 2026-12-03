import { TriggerTry } from "@avazal/ambient/services/dispatch/trigger-try";
import { PastMatches } from "@avazal/ambient/services/past-matches";
import { Triggers } from "@avazal/ambient/services/triggers";
import {
  classifyTriggerEvent,
  TRIGGER_EVENT_CONFLICT,
} from "@avazal/schema/ambient/triggers/trigger-event";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { CurrentMember } from "@avazal/schema/principal";
import { HttpApiBuilder } from "@effect/platform";
import { Effect } from "effect";
import { describeGithubDraft, previewTrigger } from "./trigger-preview";

export const TriggersApiLive = HttpApiBuilder.group(
  AvazalApi,
  "triggers",
  (handlers) =>
    Effect.gen(function* () {
      const triggers = yield* Triggers;
      const pastMatches = yield* PastMatches;
      const tries = yield* TriggerTry;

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
        .handle("describe", ({ payload }) =>
          Effect.gen(function* () {
            const event = classifyTriggerEvent(
              payload.text,
              payload.current?.prompt
            );
            if (event === "conflict") {
              return TRIGGER_EVENT_CONFLICT;
            }
            if (event === "github") {
              return yield* describeGithubDraft(payload.currentGithub);
            }
            const member = yield* CurrentMember;
            return yield* triggers.describe(member, payload);
          }).pipe(Effect.withSpan("TriggersApi.describe"))
        )
        .handle("preview", ({ payload }) => previewTrigger(payload))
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
        )
        .handle("matches", ({ payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            pastMatches.list(member, payload)
          ).pipe(Effect.withSpan("TriggersApi.matches"))
        )
        .handle("matchLevels", ({ payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            pastMatches.levels(member, payload)
          ).pipe(Effect.withSpan("TriggersApi.matchLevels"))
        )
        .handle("miss", ({ path, payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            pastMatches.miss(member, path.triggerId, payload.message)
          ).pipe(Effect.withSpan("TriggersApi.miss"))
        )
        .handle("runs", () =>
          Effect.flatMap(CurrentMember, triggers.runs).pipe(
            Effect.withSpan("TriggersApi.runs")
          )
        )
        .handle("skips", () =>
          Effect.flatMap(CurrentMember, triggers.skips).pipe(
            Effect.withSpan("TriggersApi.skips")
          )
        )
        .handle("runNow", ({ path }) =>
          Effect.flatMap(CurrentMember, (member) =>
            tries.runNow(member, path.triggerId)
          ).pipe(Effect.withSpan("TriggersApi.runNow"))
        )
        .handle("retry", ({ path }) =>
          Effect.flatMap(CurrentMember, (member) =>
            tries.retry(member, path.runId)
          ).pipe(Effect.withSpan("TriggersApi.retry"))
        );
    })
);
