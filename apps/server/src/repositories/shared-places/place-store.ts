import type { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import type { Database } from "@avazal/db/client";
import { tracedQuery } from "@avazal/db-client/traced-query";
import { Array as Arr, type Context, Effect } from "effect";

export interface PlaceStore {
  readonly db: Context.Tag.Service<typeof Database>;
  readonly sealed: Context.Tag.Service<typeof SealedTables>;
}

export const traced = tracedQuery("SharedPlaces");

export const unlessEmpty = <A, E, R>(
  items: readonly unknown[],
  run: () => Effect.Effect<readonly A[], E, R>
): Effect.Effect<readonly A[], E, R> =>
  Arr.isEmptyReadonlyArray(items) ? Effect.succeed([]) : run();

export const uniqueOf = <A>(items: Iterable<A>) => [...new Set(items)];

export const displayNameOf = (member: {
  readonly displayName: string | null;
  readonly name: string;
}) => member.displayName || member.name;
