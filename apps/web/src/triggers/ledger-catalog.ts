import { queryOptions, useQuery } from "@tanstack/react-query";
import { Schema } from "effect";
import { LedgerCatalogReply } from "@/ledger/api/contract/ledger-catalog-reply";
import { ledger } from "@/ledger/api/ledger";
import {
  ledgerWhenCatalog,
  type ProviderCatalog as ReadyCatalog,
  type WhenCatalog,
} from "@/triggers/ledger-when-catalog";

type Entry = (typeof LedgerCatalogReply.Type.items)[number];

const decodeCatalog = Schema.decodeUnknownSync(LedgerCatalogReply);

const ledgerCatalogOptions = queryOptions({
  queryKey: ["ledger", "triggers", "events"] as const,
  queryFn: async () => decodeCatalog(await ledger("triggers.events", {})),
  retry: false,
  select: ledgerWhenCatalog<Entry>,
});

export function useLedgerCatalog() {
  const { data, isPending } = useQuery(ledgerCatalogOptions);
  return isPending ? null : (data ?? ledgerWhenCatalog(undefined));
}

export type LedgerCatalog = WhenCatalog<Entry>;

export type ProviderCatalog = ReadyCatalog<Entry>;
