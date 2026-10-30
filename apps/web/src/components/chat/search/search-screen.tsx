import type { SearchType } from "@avazal/schema/chat-search-api";
import { EmptyState } from "@avazal/ui/components/empty-state";
import { Notice } from "@avazal/ui/components/notice";
import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import { cn } from "@avazal/ui/lib/utils";
import { queryTerms } from "@/chat/search-highlight";
import { searchLookups } from "@/chat/search-lookups";
import { useChatDirectory } from "@/components/chat/chat-context";
import { HomeScreen } from "@/components/chat/home/home-screen";
import { SearchFilterRow } from "@/components/chat/search/search-filter-row";
import { SearchHeader } from "@/components/chat/search/search-header";
import { SearchResults } from "@/components/chat/search/search-results";
import { SearchTabs } from "@/components/chat/search/search-tabs";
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
    return (
      <SkeletonScope loading={search.loading}>
        <SearchResults
          lookups={searchLookups(page, directory)}
          page={page}
          terms={terms}
          type={type}
        />
      </SkeletonScope>
    );
  };
  return (
    <HomeScreen data-design="chat-search">
      <SearchHeader
        onClose={search.close}
        onQuery={(next) => search.show({ query: next })}
        query={query}
      />
      <SearchTabs counts={page.counts} query={query} type={type} />
      <SearchFilterRow filters={search.filters} onFilters={search.setFilters} />
      <div
        className={cn(
          "flex min-h-0 flex-1 flex-col transition-opacity",
          search.pending && !search.loading && "opacity-70"
        )}
      >
        {body()}
      </div>
    </HomeScreen>
  );
}
