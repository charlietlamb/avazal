import { or, type SQL, sql } from "drizzle-orm";
import { Array as Arr, Effect } from "effect";
import { ContactEmails, ContactInteractions } from "./sealing/sealed-tables";
import type { Sealed } from "./types";

const ADDRESSES_PER_QUERY = 500;

const anyOf = (
  addresses: readonly string[],
  lookup: (address: string) => Effect.Effect<SQL>
) =>
  Effect.map(
    Effect.forEach(addresses, lookup, { concurrency: "unbounded" }),
    (lookups) => or(...lookups) ?? sql`false`
  );

export const byAddressChunks = <A>(
  addresses: readonly string[],
  run: (chunk: readonly string[]) => Effect.Effect<readonly A[]>
) =>
  Effect.map(
    Effect.forEach(
      Arr.chunksOf([...new Set(addresses)], ADDRESSES_PER_QUERY),
      run,
      { concurrency: "unbounded" }
    ),
    (chunks) => chunks.flat()
  );

export const emailIsOneOf = (
  sealed: Sealed,
  organizationId: string,
  addresses: readonly string[]
) =>
  anyOf(addresses, (address) =>
    sealed.lookup(ContactEmails, "addressLookup", organizationId, address)
  );

export const interactionIsWithOneOf = (
  sealed: Sealed,
  organizationId: string,
  addresses: readonly string[]
) =>
  anyOf(addresses, (address) =>
    sealed.lookup(ContactInteractions, "addressLookup", organizationId, address)
  );
