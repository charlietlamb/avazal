import { normalise } from "@avazal/contracts/search/text";
import type { Member } from "@avazal/schema/principal";
import type { ObjectId } from "@avazal/schema/refs/object-id";
import {
  type ObjectRef,
  type RefKey,
  refKey,
} from "@avazal/schema/refs/object-ref";
import type { ObjectSummary } from "@avazal/schema/refs/object-summary";
import { parseRef } from "@avazal/schema/refs/parse-ref";
import { Array as Arr, Context, Effect, Layer } from "effect";
import { type ObjectKindShape, ObjectKinds } from "./object-kinds";

const KIND_SEARCH_TIMEOUT = "1 second";

export interface ObjectRefsShape {
  readonly resolve: (
    viewer: Member,
    urls: readonly string[]
  ) => Effect.Effect<ReadonlyMap<RefKey, ObjectSummary>>;
  readonly search: (
    viewer: Member,
    text: string,
    limit: number
  ) => Effect.Effect<readonly ObjectSummary[]>;
  readonly summaries: (
    viewer: Member,
    refs: readonly ObjectRef[]
  ) => Effect.Effect<ReadonlyMap<RefKey, ObjectSummary>>;
}

export class ObjectRefs extends Context.Tag("@avazal/schema/refs/ObjectRefs")<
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

const byId = (id: ObjectId): ObjectRef => ({
  _tag: "Avazal",
  id,
  message: null,
  thread: null,
});

const closeness = (text: string) => {
  const wanted = normalise(text).join(" ");
  return (summary: ObjectSummary) => {
    const title = normalise(summary.title).join(" ");
    if (title === wanted) {
      return 0;
    }
    return title.startsWith(wanted) ? 1 : 2;
  };
};

const found = (
  kind: ObjectKindShape,
  viewer: Member,
  ids: readonly ObjectId[]
) =>
  Arr.isNonEmptyReadonlyArray(ids)
    ? kind
        .resolve(viewer, Arr.map(ids, byId))
        .pipe(
          Effect.map((summaries) =>
            ids.flatMap((id) => summaries.get(refKey(byId(id))) ?? [])
          )
        )
    : Effect.succeed([]);

export const ObjectRefsLive = Layer.effect(
  ObjectRefs,
  Effect.map(ObjectKinds, (kinds) => {
    const summaries = (viewer: Member, refs: readonly ObjectRef[]) =>
      Effect.forEach(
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
          (maps) => new Map(maps.flatMap((summaries) => [...summaries]))
        ),
        Effect.withSpan("ObjectRefs.summaries"),
        Effect.annotateLogs({ refs: refs.length })
      );
    return ObjectRefs.of({
      summaries,
      resolve: (viewer, urls) => summaries(viewer, uniqueRefs(urls)),
      search: (viewer, text, limit) =>
        Effect.forEach(
          kinds,
          (kind, index) =>
            kind.search(viewer, text, limit).pipe(
              Effect.flatMap((ids) => found(kind, viewer, ids)),
              Effect.timeout(KIND_SEARCH_TIMEOUT),
              Effect.catchTag("TimeoutException", () =>
                Effect.logWarning("ObjectRefs.search kind timed out").pipe(
                  Effect.annotateLogs({
                    kind: index,
                    timeout: KIND_SEARCH_TIMEOUT,
                  }),
                  Effect.as<readonly ObjectSummary[]>([])
                )
              )
            ),
          { concurrency: "unbounded" }
        ).pipe(
          Effect.map((perKind) => {
            const rank = closeness(text);
            return perKind
              .flatMap((summaries, kind) =>
                summaries.map((summary, place) => ({
                  summary,
                  kind,
                  place,
                  rank: rank(summary),
                }))
              )
              .sort(
                (a, b) =>
                  a.rank - b.rank || a.place - b.place || a.kind - b.kind
              )
              .slice(0, limit)
              .map(({ summary }) => summary);
          }),
          Effect.withSpan("ObjectRefs.search")
        ),
    });
  })
);
