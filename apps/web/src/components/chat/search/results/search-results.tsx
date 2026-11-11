import type { SearchPage, SearchType } from "@avazal/schema/chat/api/search";
import { List } from "@avazal/ui/components/list/list";
import { providerNote } from "@/chat/search/search-format";
import type { SearchLookups } from "@/chat/search/search-lookups";
import { HomeBody } from "@/components/chat/home/home-body";
import { ListEmpty } from "@/components/chat/home/list-empty";
import { Rows } from "@/components/chat/search/results/search-result-rows";
import { SearchTopMatches } from "@/components/chat/search/results/search-top-matches";
import { useServiceLabel } from "@/components/chat/shell/chat-context";

const EMPTY_TITLE: Record<SearchType, string> = {
  all: "No results",
  messages: "No messages",
  dms: "No messages",
  people: "No people",
  channels: "No channels",
  files: "No files",
  canvases: "No canvases",
};

const resultCount = (page: SearchPage, type: SearchType) => {
  switch (type) {
    case "all":
      return (
        page.messages.length +
        page.files.length +
        page.people.length +
        page.channels.length
      );
    case "messages":
    case "dms":
      return page.messages.length;
    case "people":
      return page.people.length;
    case "channels":
      return page.channels.length;
    default:
      return page.files.length;
  }
};

const hasMessages = (type: SearchType) =>
  type === "all" || type === "messages" || type === "dms";

export function SearchResults({
  lookups,
  page,
  terms,
  type,
}: {
  readonly lookups: SearchLookups;
  readonly page: SearchPage;
  readonly terms: readonly string[];
  readonly type: SearchType;
}) {
  const service = useServiceLabel();
  return (
    <HomeBody
      empty={
        <ListEmpty
          description="Try different words, or remove a filter."
          title={EMPTY_TITLE[type]}
        />
      }
      footer={
        hasMessages(type) ? (
          <p className="px-3 pt-3.5 text-2xs text-ink-subtle">
            {providerNote(page.provider, service)}
          </p>
        ) : null
      }
      isEmpty={resultCount(page, type) === 0}
    >
      <List>
        {type === "all" ? (
          <SearchTopMatches lookups={lookups} page={page} terms={terms} />
        ) : null}
        <Rows lookups={lookups} page={page} terms={terms} type={type} />
      </List>
    </HomeBody>
  );
}
