import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { CurrentMember } from "@avazal/schema/principal";
import { ObjectRefs } from "@avazal/schema/refs/object-refs";
import { MAX_SEARCH_RESULTS } from "@avazal/schema/refs/refs-api";
import { HttpApiBuilder } from "@effect/platform";
import { Effect } from "effect";

export const RefsApiLive = HttpApiBuilder.group(AvazalApi, "refs", (handlers) =>
  Effect.gen(function* () {
    const refs = yield* ObjectRefs;

    return handlers
      .handle("resolve", ({ payload }) =>
        Effect.flatMap(CurrentMember, (member) =>
          refs.resolve(member, payload.urls)
        ).pipe(
          Effect.map((found) => Object.fromEntries(found)),
          Effect.withSpan("RefsApi.resolve")
        )
      )
      .handle("search", ({ urlParams }) =>
        Effect.flatMap(CurrentMember, (member) =>
          refs.search(
            member,
            urlParams.q,
            urlParams.limit ?? MAX_SEARCH_RESULTS
          )
        ).pipe(Effect.withSpan("RefsApi.search"))
      );
  })
);
