import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import type { Chain } from "@/ledger/api/contract/chain";
import { chainEarlierOptions } from "@/ledger/queries/chain-queries";

export function useEarlierEvents(
  chain: Pick<Chain, "id" | "leading" | "omitted">
) {
  const [open, setOpen] = useState(false);
  const { data } = useQuery({
    ...chainEarlierOptions(chain),
    enabled: chain.omitted > 0,
  });
  return {
    open,
    loading: open && chain.omitted > 0 && data === undefined,
    events: open ? (data ?? []) : [],
    toggle: () => setOpen((shown) => !shown),
  };
}
