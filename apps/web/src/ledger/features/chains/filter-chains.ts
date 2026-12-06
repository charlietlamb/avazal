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
  q,
}: ChainsSearch): ChainsFilter => ({
  ...(state === undefined ? {} : { board: state }),
  ...(person === undefined ? {} : { person }),
  ...(q?.trim() ? { q: q.trim() } : {}),
  from: rangeStart(range ?? DEFAULT_RANGE),
});

export const groupChains = (chains: readonly ChainSummary[]) =>
  CHAIN_TONES.map((tone) => ({
    title: TONE_LABEL[tone],
    chains: chains.filter((chain) => toneOf(chain.state) === tone),
  }));
