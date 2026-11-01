import type { Member } from "@avazal/schema/principal";
import {
  type ObjectRef,
  type RefKey,
  refKey,
} from "@avazal/schema/refs/object-ref";
import type { ObjectSummary } from "@avazal/schema/refs/object-summary";
import { parseRef } from "@avazal/schema/refs/parse-ref";
import { Array as Arr, Context, Effect, Layer } from "effect";
import { ObjectKinds } from "./object-kinds";

export interface ObjectRefsShape {
  readonly resolve: (
    viewer: Member,
    urls: readonly string[]
  ) => Effect.Effect<ReadonlyMap<RefKey, ObjectSummary>>;
}

export class ObjectRefs extends Context.Tag("@avazal/refs/ObjectRefs")<
  ObjectRefs,
  ObjectRefsShape
>() {}

const uniqueRefs = (urls: readonly string[]) => {
  const refs = new Map<RefKey, ObjectRef>();
  for (const url of urls) {
    const ref = parseRef(url);
    if (ref !== null) {
      refs.set(refKey(ref), ref);
    }
  }
  return [...refs.values()];
};

export const ObjectRefsLive = Layer.effect(
  ObjectRefs,
  Effect.map(ObjectKinds, (kinds) =>
    ObjectRefs.of({
      resolve: (viewer, urls) => {
        const refs = uniqueRefs(urls);
        return Effect.forEach(
          kinds,
          (kind) => {
            const owned = refs.filter(kind.owns);
            return Arr.isNonEmptyReadonlyArray(owned)
              ? kind.resolve(viewer, owned)
              : Effect.succeed(new Map<RefKey, ObjectSummary>());
          },
          { concurrency: "unbounded" }
        ).pipe(
          Effect.map(
            (found) => new Map(found.flatMap((summaries) => [...summaries]))
          ),
          Effect.withSpan("ObjectRefs.resolve"),
          Effect.annotateLogs({ refs: refs.length })
        );
      },
    })
  )
);
