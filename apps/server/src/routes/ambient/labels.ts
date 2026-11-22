import { AmbientLabels } from "@avazal/ambient/services/labels";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { CurrentMember } from "@avazal/schema/principal";
import { HttpApiBuilder } from "@effect/platform";
import { Effect } from "effect";

export const AmbientApiLive = HttpApiBuilder.group(
  AvazalApi,
  "ambient",
  (handlers) =>
    Effect.map(AmbientLabels, (labels) =>
      handlers.handle("labels", () =>
        Effect.flatMap(CurrentMember, labels.shadow).pipe(
          Effect.withSpan("AmbientApi.labels")
        )
      )
    )
);
