import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { HttpApiBuilder } from "@effect/platform";
import { Effect } from "effect";

export const BillingApiLive = HttpApiBuilder.group(
  AvazalApi,
  "billing",
  (handlers) =>
    handlers.handle("access", () =>
      Effect.void.pipe(Effect.withSpan("BillingApi.access"))
    )
);
