import { TriggerNotFound } from "@avazal/schema/ambient/triggers/errors";
import { PublicApi } from "@avazal/schema/public/public-api";
import { HttpApiBuilder, HttpApiError } from "@effect/platform";
import { Effect } from "effect";

const notFound = (name: string) =>
  Effect.fail(new TriggerNotFound({ message: "No such trigger." })).pipe(
    Effect.withSpan(`PublicTriggers.${name}`)
  );

const forbidden = (name: string) =>
  Effect.fail(new HttpApiError.Forbidden()).pipe(
    Effect.withSpan(`PublicTriggers.${name}`)
  );

export const PublicTriggersLive = HttpApiBuilder.group(
  PublicApi,
  "triggers",
  (handlers) =>
    handlers
      .handle("list", () =>
        Effect.succeed({ items: [], nextCursor: null }).pipe(
          Effect.withSpan("PublicTriggers.triggers_list")
        )
      )
      .handle("get", () => notFound("triggers_get"))
      .handle("describe", () => forbidden("triggers_describe"))
      .handle("create", () => forbidden("triggers_create"))
      .handle("pause", () => notFound("triggers_pause"))
      .handle("update", () => notFound("triggers_update"))
      .handle("remove", () => notFound("triggers_remove"))
      .handle("run_now", () => notFound("triggers_run_now"))
      .handle("set_enabled", () => notFound("triggers_set_enabled"))
);
