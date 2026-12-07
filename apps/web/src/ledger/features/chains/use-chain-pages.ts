import { useSuspenseInfiniteQuery } from "@tanstack/react-query";
import { toChainsFilter } from "@/ledger/features/chains/filter-chains";
import { useChainsSearch } from "@/ledger/features/chains/use-chains-search";
import { chainPagesOptions } from "@/ledger/queries/chain-queries";

export type ChainPagesEnd = "more" | "error" | "done";

const FETCH_AHEAD = "0px 0px 300% 0px";

const endOf = (hasNextPage: boolean, failed: boolean): ChainPagesEnd => {
  if (failed) {
    return "error";
  }
  return hasNextPage ? "more" : "done";
};

export function useChainPages() {
  const { search } = useChainsSearch();
  const { data, hasNextPage, isFetching, isFetchNextPageError, fetchNextPage } =
    useSuspenseInfiniteQuery(chainPagesOptions(toChainsFilter(search)));
  const chains = data.pages.flatMap((page) => page.items);
  const end = endOf(hasNextPage, isFetchNextPageError);
  const ready = end === "more" && !isFetching;

  const watch = (node: HTMLDivElement | null) => {
    if (node === null || !ready) {
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          observer.disconnect();
          fetchNextPage({ cancelRefetch: false });
        }
      },
      { root: node.closest("[data-chain-scroll]"), rootMargin: FETCH_AHEAD }
    );
    observer.observe(node);
    return () => observer.disconnect();
  };

  return { chains, end, watch, retry: () => fetchNextPage() };
}
