import { AmbientLabels } from "@avazal/ai/repositories/ambient/ambient-labels";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { CurrentMember } from "@avazal/schema/principal";
import { HttpApiBuilder } from "@effect/platform";
import { DateTime, Effect } from "effect";

export const AmbientApiLive = HttpApiBuilder.group(
  AvazalApi,
  "ambient",
  (handlers) =>
    Effect.gen(function* () {
      const labels = yield* AmbientLabels;

      return handlers.handle("labels", () =>
        Effect.gen(function* () {
          const member = yield* CurrentMember;
          const since = DateTime.subtract(yield* DateTime.now, { days: 1 });
          return yield* labels.recent(
            member.organizationId,
            DateTime.toDate(since)
          );
        }).pipe(Effect.withSpan("AmbientApi.labels"))
      );
    })
);
