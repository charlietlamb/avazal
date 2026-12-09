import { useQuery } from "@tanstack/react-query";
import { Schema } from "effect";
import { LedgerCatalogReply } from "@/ledger/api/contract/ledger-catalog-reply";
import { ledger } from "@/ledger/api/ledger";
import { sessionOptions } from "@/ledger/queries/settings-queries";
import {
  ledgerWhenCatalog,
  type ProviderCatalog as ReadyCatalog,
  type WhenCatalog,
} from "@/triggers/ledger-when-catalog";

type Entry = (typeof LedgerCatalogReply.Type.items)[number];

const decodeCatalog = Schema.decodeUnknownSync(LedgerCatalogReply);

export function useLedgerCatalog() {
  const { data: session } = useQuery(sessionOptions());
  const { data, isError, isPending } = useQuery({
    queryKey: [
      "ledger",
      "triggers",
      "events",
      session?.workspace.id,
      session?.person.id,
    ],
    queryFn: async () => decodeCatalog(await ledger("triggers.events", {})),
    enabled: session !== undefined,
    retry: false,
    select: ledgerWhenCatalog<Entry>,
  });
  if (isPending) {
    return null;
  }
  return (isError ? undefined : data) ?? ledgerWhenCatalog(undefined);
}

export type LedgerCatalog = WhenCatalog<Entry>;

export type ProviderCatalog = ReadyCatalog<Entry>;
