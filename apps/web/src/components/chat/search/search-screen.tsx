import type { SearchType } from "@avazal/schema/chat-search-api";
import { EmptyState } from "@avazal/ui/components/empty-state";
import { Notice } from "@avazal/ui/components/notice";
import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import { cn } from "@avazal/ui/lib/utils";
import { queryTerms } from "@/chat/search-highlight";
import { searchLookups } from "@/chat/search-lookups";
import { useChatDirectory } from "@/components/chat/chat-context";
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
        <EmptyState variant="list">
          <EmptyState.Content>
            <EmptyState.Title>Search your workspace</EmptyState.Title>
            <EmptyState.Description>
              Find messages, files, people and channels. Esc closes search.
            </EmptyState.Description>
          </EmptyState.Content>
        </EmptyState>
      );
    }
    if (search.failed) {
      return (
        <div className="flex justify-center px-6 pt-16 pb-10">
          <Notice variant="failure">
            <Notice.Icon />
            <Notice.Body>
              <Notice.Title>Search isn't working</Notice.Title>
              <Notice.Text>
                Slack didn't answer. Try again in a moment.
              </Notice.Text>
            </Notice.Body>
            <Notice.Action onClick={search.retry}>Try again</Notice.Action>
          </Notice>
        </div>
      );
    }
    if (empty) {
      return (
        <EmptyState variant="list">
          <EmptyState.Content>
            <EmptyState.Title>No results</EmptyState.Title>
            <EmptyState.Description>
              Try different words, or remove a filter.
            </EmptyState.Description>
          </EmptyState.Content>
        </EmptyState>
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
