import type { ChainSummary } from "@/ledger/api/contract/chain";
import { isEnded } from "@/ledger/features/chains/chain-states";
import type { ChainsSearch } from "@/ledger/features/chains/chains-search";

const DAY = 86_400_000;

const RANGE_DAYS = { today: 1, week: 7, month: 30 } as const;

export const DEFAULT_RANGE = "week";

const since = (range: keyof typeof RANGE_DAYS) =>
  new Date().setHours(0, 0, 0, 0) - (RANGE_DAYS[range] - 1) * DAY;

export const filterChains = (
  chains: readonly ChainSummary[],
  { q, state, person, range = DEFAULT_RANGE }: ChainsSearch
) => {
  const needle = q?.trim().toLowerCase();
  const earliest = since(range);
  return chains.filter(
    (chain) =>
      (state === undefined || chain.state === state) &&
      (person === undefined ||
        chain.people.some((member) => member.id === person)) &&
      (needle === undefined ||
        `${chain.key} ${chain.title}`.toLowerCase().includes(needle)) &&
      new Date(chain.lastEventAt).getTime() >= earliest
  );
};

export const groupChains = (chains: readonly ChainSummary[]) => [
  {
    title: "Open",
    chains: chains.filter(
      (chain) => chain.state !== "shipped" && !isEnded(chain.state)
    ),
  },
  {
    title: "Shipped",
    chains: chains.filter((chain) => chain.state === "shipped"),
  },
  {
    title: "Closed",
    chains: chains.filter((chain) => isEnded(chain.state)),
  },
];
