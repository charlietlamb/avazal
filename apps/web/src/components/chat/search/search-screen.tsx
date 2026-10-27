import type { SearchType } from "@avazal/schema/chat-search-api";
import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import { cn } from "@avazal/ui/lib/utils";
import { queryTerms } from "@/chat/search-highlight";
import { searchLookups } from "@/chat/search-lookups";
import { useChatDirectory } from "@/components/chat/chat-context";
import { ListEmpty } from "@/components/chat/home/list-empty";
import { SearchFilterBar } from "@/components/chat/search/search-filter-bar";
import { SearchHeader } from "@/components/chat/search/search-header";
import {
  resultCount,
  SearchResults,
  sideCount,
} from "@/components/chat/search/search-results";
import { useSearchScreen } from "@/components/chat/search/use-search-screen";

export function SearchScreen({
  query,
  type,
}: {
  readonly query: string;
  readonly type: SearchType;
}) {
  const directory = useChatDirectory();
  const search = useSearchScreen({ query, type });
  const { page } = search;
  const terms = queryTerms(query);
  const empty =
    search.searched &&
    !search.loading &&
    resultCount(page, type) + sideCount(page, type) === 0;
  const body = () => {
    if (!search.searched) {
      return (
        <ListEmpty
          description="Find messages, files, people and channels. Esc closes search."
          title="Search your workspace"
        />
      );
    }
    if (search.failed) {
      return (
        <ListEmpty
          description="Something went wrong. Try again in a moment."
          title="Search isn't working"
        />
      );
    }
    if (empty) {
      return (
        <ListEmpty
          description="Try different words, or remove a filter."
          title="No results"
        />
      );
    }
    return (
      <SkeletonScope loading={search.loading}>
        <SearchResults
          lookups={searchLookups(page, directory)}
          onType={(next) => search.show({ type: next })}
          page={page}
          terms={terms}
          type={type}
        />
      </SkeletonScope>
    );
  };
  return (
    <section
      className="flex min-h-0 min-w-0 flex-1 flex-col"
      data-design="chat-search"
    >
      <SearchHeader
        onClose={search.close}
        onQuery={(next) => search.show({ query: next })}
        query={query}
      />
      <SearchFilterBar
        counts={page.counts}
        filters={search.filters}
        onFilters={search.setFilters}
        onType={(next) => search.show({ type: next })}
        type={type}
      />
      <div
        className={cn(
          "flex min-h-0 flex-1 flex-col transition-opacity",
          search.pending && !search.loading && "opacity-70"
        )}
      >
        {body()}
      </div>
    </section>
  );
}
