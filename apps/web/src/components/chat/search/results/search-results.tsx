import type { SearchPage } from "@avazal/schema/chat/api/search";
import { Button } from "@avazal/ui/components/buttons/button";
import { List } from "@avazal/ui/components/list/list";
import { LIST_HEADING } from "@avazal/ui/lib/styles/navigation/list-styles";
import { plural } from "@avazal/ui/lib/text/plural";
import { MagnifyingGlassIcon } from "@phosphor-icons/react";
import { type SearchFilters, typeCount } from "@/chat/search/search-filters";
import type { SearchLookups } from "@/chat/search/search-lookups";
import type { SearchView } from "@/chat/view/chat-view";
import { HomeBody } from "@/components/chat/home/home-body";
import { ListEmpty } from "@/components/chat/home/list-empty";
import { ListEnd } from "@/components/chat/home/list-end";
import {
  Rows,
  rowCount,
} from "@/components/chat/search/results/search-result-rows";

const widen = (filters: SearchFilters) => {
  if (filters.date !== null) {
    return { label: "Search any time", filters: { ...filters, date: null } };
  }
  if (filters.from !== null || filters.in !== null) {
    return {
      label: "Clear filters",
      filters: { ...filters, from: null, in: null },
    };
  }
  return null;
};

export function SearchResults({
  growing,
  loading,
  lookups,
  onFilters,
  onMore,
  page,
  terms,
  view,
}: {
  readonly growing: boolean;
  readonly loading: boolean;
  readonly lookups: SearchLookups;
  readonly onFilters: (filters: SearchFilters) => void;
  readonly onMore: () => void;
  readonly page: SearchPage;
  readonly terms: readonly string[];
  readonly view: SearchView;
}) {
  const wider = widen(view.filters);
  const query = view.query.trim();
  return (
    <HomeBody
      empty={
        <ListEmpty
          action={
            wider === null ? undefined : (
              <Button
                onClick={() => onFilters(wider.filters)}
                size="mail"
                variant="line"
              >
                {wider.label}
              </Button>
            )
          }
          description={
            query === ""
              ? "Nothing matched these filters."
              : `Nothing matched “${query}”.`
          }
          glyph={MagnifyingGlassIcon}
          title="No results"
          tone="missing"
        />
      }
      footer={<ListEnd onReach={page.more && !growing ? onMore : null} />}
      isEmpty={rowCount(page, view.type) === 0}
    >
      <p className={LIST_HEADING}>
        {loading
          ? " "
          : plural(typeCount(page.counts, view.type), "result", "results")}
      </p>
      <List aria-label="Search results">
        <Rows lookups={lookups} page={page} terms={terms} type={view.type} />
      </List>
    </HomeBody>
  );
}
