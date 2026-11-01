import { ObjectRefs } from "@avazal/refs/object-refs";
import { CurrentMember } from "@avazal/schema/principal";
import type { ResolveRefs } from "@avazal/schema/refs/refs-api";
import { Effect } from "effect";

export const resolveRefs = ({ payload }: { readonly payload: ResolveRefs }) =>
  Effect.gen(function* () {
    const found = yield* (yield* ObjectRefs).resolve(
      yield* CurrentMember,
      payload.urls
    );
    return Object.fromEntries(found);
  }).pipe(Effect.withSpan("RefsApi.resolve"));
