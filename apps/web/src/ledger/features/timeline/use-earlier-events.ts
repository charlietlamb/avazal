import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import type { Chain } from "@/ledger/api/contract/chain";
import { chainEarlierOptions } from "@/ledger/queries/chain-queries";

export function useEarlierEvents({
  id,
  omitted,
}: Pick<Chain, "id" | "omitted">) {
  const [open, setOpen] = useState(false);
  const client = useQueryClient();
  const options = chainEarlierOptions(id, omitted);
  const { data } = useQuery({ ...options, enabled: open });
  return {
    open,
    loading: open && data === undefined,
    events: open ? (data ?? []) : [],
    toggle: () => setOpen((shown) => !shown),
    prefetch: () => client.prefetchQuery(options),
  };
}
