import { List } from "@avazal/ui/components/list/list";
import { Notice } from "@avazal/ui/components/notice/notice";
import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import { plural } from "@avazal/ui/lib/text/plural";
import { cn } from "@avazal/ui/lib/utils";
import { type MouseEvent, useRef } from "react";
import { typeCount } from "@/chat/search/search-filters";
import { queryTerms } from "@/chat/search/search-highlight";
import { searchLookups } from "@/chat/search/search-lookups";
import type { SearchView } from "@/chat/view/chat-view";
import { HomeScreen } from "@/components/chat/home/home-screen";
import {
  SearchFilterMenus,
  SearchSortMenu,
} from "@/components/chat/search/filters/search-filter-menus";
import { SearchResults } from "@/components/chat/search/results/search-results";
import { SearchHeader } from "@/components/chat/search/search-header";
import { SearchStart } from "@/components/chat/search/search-start";
import { SearchTabs } from "@/components/chat/search/search-tabs";
import { useResultCursor } from "@/components/chat/search/use-result-cursor";
import { useSearchScreen } from "@/components/chat/search/use-search-screen";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

const opensResult = (event: MouseEvent) =>
  event.target instanceof Element &&
  event.target.closest("[data-row-link]") !== null;

export function SearchScreen({ view }: { readonly view: SearchView }) {
  const directory = useChatDirectory();
  const search = useSearchScreen(view);
  const results = useRef<HTMLDivElement>(null);
  const cursor = useResultCursor(results);
  const { page } = search;
  const body = () => {
    if (!search.searched) {
      return <SearchStart onSearch={search.submit} />;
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
          growing={search.growing}
          lookups={searchLookups(page, directory)}
          onMore={search.more}
          page={page}
          terms={queryTerms(view.query)}
          type={view.type}
        />
      </SkeletonScope>
    );
  };
  return (
    <HomeScreen data-design="chat-search">
      <SearchHeader
        aside={
          <SearchSortMenu
            onSort={(sort) =>
              search.show({ filters: { ...view.filters, sort } })
            }
            sort={view.filters.sort}
          />
        }
        cursor={cursor}
        note={
          search.searched && !search.loading
            ? plural(typeCount(page.counts, "all"), "result", "results")
            : "Esc to close"
        }
        onClose={search.close}
        onQuery={(query) => search.show({ query })}
        onSubmit={search.submit}
        query={view.query}
      />
      <SearchTabs
        aside={
          <SearchFilterMenus
            filters={view.filters}
            onFilters={(filters) => search.show({ filters })}
          />
        }
        counts={page.counts}
        view={view}
      />
      <div
        className={cn(
          "flex min-h-0 flex-1 flex-col transition-opacity",
          search.pending && !search.loading && "opacity-70"
        )}
        onClickCapture={(event) => {
          if (opensResult(event)) {
            search.remember();
          }
        }}
        ref={results}
      >
        <List.Provider {...cursor.controller}>{body()}</List.Provider>
      </div>
    </HomeScreen>
  );
}
