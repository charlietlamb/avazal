import { List } from "@avazal/ui/components/list/list";
import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import {
  ClockCounterClockwiseIcon,
  MagnifyingGlassIcon,
} from "@phosphor-icons/react";
import {
  forgetRecentSearch,
  useRecentSearches,
} from "@/chat/search/recent-searches";
import { HomeBody } from "@/components/chat/home/home-body";
import { ListEmpty } from "@/components/chat/home/list-empty";
import { CloseIcon } from "@/components/icons/app-icons";

const OPERATOR = /^-?[a-z]+:\S/i;

const QueryWords = ({ query }: { readonly query: string }) =>
  query.split(" ").map((word, index) => (
    <span
      className={OPERATOR.test(word) ? "text-ink-subtle" : undefined}
      key={`${index}:${word}`}
    >
      {index === 0 ? word : ` ${word}`}
    </span>
  ));

export function SearchStart({
  onSearch,
}: {
  readonly onSearch: (query: string) => void;
}) {
  const recent = useRecentSearches();
  return (
    <HomeBody
      empty={
        <ListEmpty
          description="Find messages, files, people and channels."
          glyph={MagnifyingGlassIcon}
          title="Search your workspace"
        />
      }
      isEmpty={recent.length === 0}
    >
      <List aria-label="Recent searches">
        <List.Group label="Recent">
          {recent.map((query) => (
            <List.Row key={query} value={query}>
              <List.RowLink
                aria-label={`Search for ${query}`}
                render={
                  <button onClick={() => onSearch(query)} type="button" />
                }
              />
              <ClockCounterClockwiseIcon
                aria-hidden="true"
                className="size-4 shrink-0 text-icon"
              />
              <List.Text className="text-ink-secondary">
                <QueryWords query={query} />
              </List.Text>
              <List.Actions className="w-6">
                <button
                  aria-label={`Forget ${query}`}
                  className={cn(
                    "relative flex size-6 items-center justify-center rounded-item text-ink-faint outline-none hover:bg-alpha-4 hover:text-ink",
                    FOCUS_RING
                  )}
                  onClick={() => forgetRecentSearch(query)}
                  type="button"
                >
                  <CloseIcon />
                </button>
              </List.Actions>
            </List.Row>
          ))}
        </List.Group>
      </List>
    </HomeBody>
  );
}
