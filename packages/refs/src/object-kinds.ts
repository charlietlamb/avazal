import type { Member } from "@avazal/schema/principal";
import { type ObjectPrefix, prefixOf } from "@avazal/schema/refs/object-id";
import type {
  ObjectRef,
  RefKey,
  RefOf,
  RefTag,
} from "@avazal/schema/refs/object-ref";
import type { ObjectSummary } from "@avazal/schema/refs/object-summary";
import { Context, type Effect } from "effect";

type NonEmpty<A> = readonly [A, ...A[]];
type Resolved = Effect.Effect<ReadonlyMap<RefKey, ObjectSummary>>;

export type KindRef<Tag extends RefTag> = RefOf<Tag | "Avazal">;

export interface ObjectKindShape {
  readonly owns: (ref: ObjectRef) => boolean;
  readonly resolve: (viewer: Member, refs: NonEmpty<ObjectRef>) => Resolved;
}

export const objectKind = <Tag extends Exclude<RefTag, "Avazal">>(spec: {
  readonly prefix: ObjectPrefix;
  readonly tags: readonly Tag[];
  readonly resolve: (viewer: Member, refs: NonEmpty<KindRef<Tag>>) => Resolved;
}): ObjectKindShape => {
  const tags = new Set<RefTag>(spec.tags);
  return {
    owns: (ref) =>
      ref._tag === "Avazal"
        ? prefixOf(ref.id) === spec.prefix
        : tags.has(ref._tag),
    resolve: (viewer, refs) =>
      spec.resolve(viewer, refs as NonEmpty<KindRef<Tag>>),
  };
};

export class ObjectKinds extends Context.Tag("@avazal/refs/ObjectKinds")<
  ObjectKinds,
  readonly ObjectKindShape[]
>() {}
