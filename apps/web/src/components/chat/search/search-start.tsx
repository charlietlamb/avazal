import { List } from "@avazal/ui/components/list/list";
import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { LIST_HEADING } from "@avazal/ui/lib/styles/navigation/list-styles";
import { cn } from "@avazal/ui/lib/utils";
import { ClockCounterClockwiseIcon } from "@phosphor-icons/react";
import {
  forgetRecentSearch,
  useRecentSearches,
} from "@/chat/search/recent-searches";
import { HomeBody } from "@/components/chat/home/home-body";
import { ListEmpty } from "@/components/chat/home/list-empty";
import { CloseIcon } from "@/components/icons/app-icons";

const TIPS = [
  ["from:@maya", "Messages from someone"],
  ["in:#design", "Inside one channel or DM"],
  ['"exact phrase"', "Every word, in order"],
  ["-word", "Leave out a word"],
  ["during:march", "On a day, month or year"],
  ["after:2026-09-01", "Before or after a date"],
  ["is:thread", "Thread replies only"],
  ["has:link", "With a link, file, pin or reaction"],
] as const;

export function SearchStart({
  onSearch,
}: {
  readonly onSearch: (query: string) => void;
}) {
  const recent = useRecentSearches();
  return (
    <HomeBody>
      {recent.length === 0 ? (
        <ListEmpty
          description="Find messages, files, people and channels. Esc closes search."
          title="Search your workspace"
        />
      ) : (
        <List aria-label="Recent searches">
          <List.Group label="Recent searches">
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
                <List.Text className="text-ink-secondary">{query}</List.Text>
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
      )}
      <section aria-label="Search tips" className="pt-4">
        <h3 className={LIST_HEADING}>Narrow it down</h3>
        <dl className="grid grid-cols-[max-content_1fr] items-center gap-x-4 gap-y-2 px-3 pt-1 text-xs leading-5">
          {TIPS.map(([example, meaning]) => (
            <div className="contents" key={example}>
              <dt>
                <code className="rounded-item bg-chip px-1.5 py-0.5 font-mono text-ink-menu">
                  {example}
                </code>
              </dt>
              <dd className="text-ink-muted">{meaning}</dd>
            </div>
          ))}
        </dl>
      </section>
    </HomeBody>
  );
}
