import type { ChainSummary } from "@/ledger/api/contract/chain";
import {
  CHAIN_TONES,
  TONE_LABEL,
  toneOf,
} from "@/ledger/features/chains/chain-tone";
import type { ChainsSearch } from "@/ledger/features/chains/chains-search";
import { DEFAULT_RANGE, rangeStart } from "@/ledger/features/log/log-range";
import type { ChainsFilter } from "@/ledger/queries/chain-queries";

export const toChainsFilter = ({
  state,
  person,
  range,
}: ChainsSearch): ChainsFilter => ({
  ...(state === undefined ? {} : { board: state }),
  ...(person === undefined ? {} : { person }),
  from: rangeStart(range ?? DEFAULT_RANGE),
});

export const filterChains = (
  chains: readonly ChainSummary[],
  { q }: ChainsSearch
) => {
  const needle = q?.trim().toLowerCase();
  return needle
    ? chains.filter((chain) =>
        `${chain.key} ${chain.title}`.toLowerCase().includes(needle)
      )
    : chains;
};

export const groupChains = (chains: readonly ChainSummary[]) =>
  CHAIN_TONES.map((tone) => ({
    title: TONE_LABEL[tone],
    chains: chains.filter((chain) => toneOf(chain.state) === tone),
  }));
