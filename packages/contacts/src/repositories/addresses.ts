import type { SealedTablesAsync } from "@avazal/crypto/sealed-tables-async";
import { or, type SQL, sql } from "drizzle-orm";
import { Array as Arr } from "effect";
import { ContactEmails, ContactInteractions } from "./sealed-tables";

const ADDRESSES_PER_QUERY = 500;

const anyOf = async (
  addresses: readonly string[],
  lookup: (address: string) => Promise<SQL>
) => or(...(await Promise.all(addresses.map(lookup)))) ?? sql`false`;

export const byAddressChunks = async <A>(
  addresses: readonly string[],
  run: (chunk: readonly string[]) => Promise<readonly A[]>
) =>
  (
    await Promise.all(
      Arr.chunksOf([...new Set(addresses)], ADDRESSES_PER_QUERY).map(run)
    )
  ).flat();

export const emailIsOneOf = (
  sealed: SealedTablesAsync,
  organizationId: string,
  addresses: readonly string[]
) =>
  anyOf(addresses, (address) =>
    sealed.lookup(ContactEmails, "addressLookup", organizationId, address)
  );

export const interactionIsWithOneOf = (
  sealed: SealedTablesAsync,
  organizationId: string,
  addresses: readonly string[]
) =>
  anyOf(addresses, (address) =>
    sealed.lookup(ContactInteractions, "addressLookup", organizationId, address)
  );
