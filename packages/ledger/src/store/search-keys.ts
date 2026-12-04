import type { SearchQuery } from "@avazal/contracts/search/query";
import { termsMatch } from "@avazal/crypto/blind/blind-sql";
import { Keyring } from "@avazal/crypto/keys/keyring";
import { ledgerScope } from "@avazal/crypto/scopes/scope";
import { sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { Effect } from "effect";
import { events } from "../db/tables/events";
import { unavailable } from "./store-call";

const SEARCH_SCOPE = "search";
const searched = alias(events, "e");

export const searchKeys = (orgId: string) =>
  unavailable(
    Effect.flatMap(Keyring, (keyring) =>
      keyring.forScope(ledgerScope(orgId, SEARCH_SCOPE))
    )
  );

export const searchMatch = (orgId: string, terms: SearchQuery) =>
  Effect.map(
    searchKeys(orgId),
    (keys) => termsMatch(keys, searched.searchTerms, terms) ?? sql`false`
  );
