import type { Member } from "@avazal/schema/principal";
import {
  type ObjectId,
  type ObjectPrefix,
  prefixOf,
} from "@avazal/schema/refs/object-id";
import {
  type ObjectRef,
  type RefKey,
  type RefOf,
  type RefTag,
  refKey,
} from "@avazal/schema/refs/object-ref";
import type { ObjectSummary } from "@avazal/schema/refs/object-summary";
import { Context, type Effect } from "effect";

type NonEmpty<A> = readonly [A, ...A[]];
type Resolved = Effect.Effect<ReadonlyMap<RefKey, ObjectSummary>>;
type Found = Effect.Effect<readonly ObjectId[]>;

export type KindRef<Tag extends RefTag> = RefOf<Tag | "Avazal">;

export interface ObjectKindShape {
  readonly owns: (ref: ObjectRef) => boolean;
  readonly resolve: (viewer: Member, refs: NonEmpty<ObjectRef>) => Resolved;
  readonly search: (viewer: Member, text: string, limit: number) => Found;
}

export const objectKind = <Tag extends Exclude<RefTag, "Avazal">>(spec: {
  readonly prefix: ObjectPrefix;
  readonly resolve: (viewer: Member, refs: NonEmpty<KindRef<Tag>>) => Resolved;
  readonly search: (viewer: Member, text: string, limit: number) => Found;
  readonly tags: readonly Tag[];
}): ObjectKindShape => {
  const tags = new Set<RefTag>(spec.tags);
  return {
    owns: (ref) =>
      ref._tag === "Avazal"
        ? prefixOf(ref.id) === spec.prefix
        : tags.has(ref._tag),
    resolve: (viewer, refs) =>
      spec.resolve(viewer, refs as NonEmpty<KindRef<Tag>>),
    search: spec.search,
  };
};

export const summariesByRef = <Ref extends ObjectRef>(
  refs: readonly Ref[],
  summarize: (ref: Ref) => ObjectSummary | undefined
): ReadonlyMap<RefKey, ObjectSummary> =>
  new Map(
    refs.flatMap((ref) => {
      const summary = summarize(ref);
      return summary === undefined ? [] : [[refKey(ref), summary] as const];
    })
  );

export class ObjectKinds extends Context.Tag("@avazal/schema/refs/ObjectKinds")<
  ObjectKinds,
  readonly ObjectKindShape[]
>() {}
