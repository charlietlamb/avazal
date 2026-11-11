import type { SearchType } from "@avazal/schema/chat/api/search";
import { Notice } from "@avazal/ui/components/notice/notice";
import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import { plural } from "@avazal/ui/lib/text/plural";
import { cn } from "@avazal/ui/lib/utils";
import { typeCount } from "@/chat/search/search-filters";
import { queryTerms } from "@/chat/search/search-highlight";
import { searchLookups } from "@/chat/search/search-lookups";
import { HomeScreen } from "@/components/chat/home/home-screen";
import { ListEmpty } from "@/components/chat/home/list-empty";
import { SearchFilterMenus } from "@/components/chat/search/filters/search-filter-menus";
import { SearchResults } from "@/components/chat/search/results/search-results";
import { SearchHeader } from "@/components/chat/search/search-header";
import { SearchTabs } from "@/components/chat/search/search-tabs";
import { useSearchScreen } from "@/components/chat/search/use-search-screen";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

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
        <ListEmpty
          description="Find messages, files, people and channels. Esc closes search."
          title="Search your workspace"
        />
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
        note={
          search.searched && !search.loading
            ? plural(typeCount(page.counts, "all"), "result", "results")
            : "Esc to close"
        }
        onClose={search.close}
        onQuery={(next) => search.show({ query: next })}
        query={query}
      />
      <SearchTabs
        aside={
          <SearchFilterMenus
            filters={search.filters}
            onFilters={search.setFilters}
          />
        }
        counts={page.counts}
        query={query}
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
    </HomeScreen>
  );
}
