import { ObjectRefs } from "@avazal/refs/object-refs";
import { CurrentMember } from "@avazal/schema/principal";
import {
  MAX_SEARCH_RESULTS,
  type SearchRefs,
} from "@avazal/schema/refs/refs-api";
import { Effect } from "effect";

export const searchRefs = ({ urlParams }: { readonly urlParams: SearchRefs }) =>
  Effect.gen(function* () {
    return yield* (yield* ObjectRefs).search(
      yield* CurrentMember,
      urlParams.q,
      urlParams.limit ?? MAX_SEARCH_RESULTS
    );
  }).pipe(Effect.withSpan("RefsApi.search"));
