import type { SearchPage, SearchType } from "@avazal/schema/chat/api/search";
import { List } from "@avazal/ui/components/list/list";
import { providerNote } from "@/chat/search/search-format";
import type { SearchLookups } from "@/chat/search/search-lookups";
import { HomeBody } from "@/components/chat/home/home-body";
import { ListEmpty } from "@/components/chat/home/list-empty";
import { SearchFileRow } from "@/components/chat/search/results/search-file-row";
import { SearchPersonRow } from "@/components/chat/search/results/search-person-row";
import { Rows } from "@/components/chat/search/results/search-result-rows";
import { useServiceLabel } from "@/components/chat/shell/chat-context";

const SIDE_ROWS = 3;

const EMPTY_TITLE: Record<SearchType, string> = {
  messages: "No messages",
  dms: "No messages",
  people: "No people",
  channels: "No channels",
  files: "No files",
  canvases: "No canvases",
};

const hasMessageResults = (type: SearchType) =>
  type === "messages" || type === "dms";

const resultCount = (page: SearchPage, type: SearchType) => {
  switch (type) {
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

const KIND_EMPTY_COPY = "Try different words, or remove a filter.";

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
  const withSide = hasMessageResults(type);
  const people = withSide ? page.people.slice(0, SIDE_ROWS) : [];
  const files = withSide ? page.files.slice(0, SIDE_ROWS) : [];
  return (
    <HomeBody
      empty={
        <ListEmpty description={KIND_EMPTY_COPY} title={EMPTY_TITLE[type]} />
      }
      footer={
        withSide ? (
          <p className="px-3 pt-3.5 text-2xs text-ink-subtle">
            {providerNote(page.provider, service)}
          </p>
        ) : null
      }
      isEmpty={resultCount(page, type) + people.length + files.length === 0}
    >
      <List>
        {people.length === 0 ? null : (
          <List.Group label="People">
            {people.map((member) => (
              <SearchPersonRow
                key={member.externalId}
                member={member}
                members={lookups.members}
                terms={terms}
              />
            ))}
          </List.Group>
        )}
        {files.length === 0 ? null : (
          <List.Group label="Files">
            {files.map((hit) => (
              <SearchFileRow
                hit={hit}
                key={hit.file.id}
                lookups={lookups}
                terms={terms}
              />
            ))}
          </List.Group>
        )}
        {withSide ? (
          <List.Group label="Messages">
            <Rows lookups={lookups} page={page} terms={terms} type={type} />
          </List.Group>
        ) : (
          <Rows lookups={lookups} page={page} terms={terms} type={type} />
        )}
      </List>
    </HomeBody>
  );
}
