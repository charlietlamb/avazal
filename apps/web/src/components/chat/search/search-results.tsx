import type { SearchPage, SearchType } from "@avazal/schema/chat-search-api";
import { EmptyState } from "@avazal/ui/components/empty-state";
import { List } from "@avazal/ui/components/list";
import { providerNote } from "@/chat/search-format";
import type { SearchLookups } from "@/chat/search-lookups";
import { useChatDirectory } from "@/components/chat/chat-context";
import { SearchChannelRow } from "@/components/chat/search/search-channel-row";
import { SearchFileRow } from "@/components/chat/search/search-file-row";
import { SearchMessageRow } from "@/components/chat/search/search-message-row";
import { SearchPersonRow } from "@/components/chat/search/search-person-row";
import { SearchSideSection } from "@/components/chat/search/search-side-section";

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

export const sideCount = (page: SearchPage, type: SearchType) =>
  hasMessageResults(type) ? page.people.length + page.files.length : 0;

export const resultCount = (page: SearchPage, type: SearchType) => {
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

function MainList({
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
  const { capabilities } = useChatDirectory();
  if (resultCount(page, type) === 0) {
    return (
      <EmptyState variant="list">
        <EmptyState.Content>
          <EmptyState.Title>{EMPTY_TITLE[type]}</EmptyState.Title>
          <EmptyState.Description>
            Try different words, or remove a filter.
          </EmptyState.Description>
        </EmptyState.Content>
      </EmptyState>
    );
  }
  switch (type) {
    case "messages":
    case "dms":
      return (
        <>
          <List className="flex-1" density="comfortable">
            {page.messages.map((hit) => (
              <SearchMessageRow
                conversation={lookups.conversations.get(
                  hit.message.conversationId
                )}
                key={`${hit.message.conversationId}:${hit.message.id}`}
                members={lookups.members}
                message={hit.message}
                terms={terms}
              />
            ))}
          </List>
          <p className="pt-3.5 text-2xs text-ink-subtle">
            {providerNote(page.provider, capabilities?.linkOut?.label ?? null)}
          </p>
        </>
      );
    case "people":
      return (
        <List density="card">
          {page.people.map((member) => (
            <SearchPersonRow
              key={member.externalId}
              member={member}
              members={lookups.members}
            />
          ))}
        </List>
      );
    case "channels":
      return (
        <List density="card">
          {page.channels.map((conversation) => (
            <SearchChannelRow
              conversation={conversation}
              key={conversation.id}
              members={lookups.members}
              terms={terms}
            />
          ))}
        </List>
      );
    default:
      return (
        <List density="card">
          {page.files.map((hit) => (
            <SearchFileRow
              hit={hit}
              key={hit.file.id}
              lookups={lookups}
              terms={terms}
            />
          ))}
        </List>
      );
  }
}

function Side({
  lookups,
  onType,
  page,
  terms,
}: {
  readonly lookups: SearchLookups;
  readonly onType: (type: SearchType) => void;
  readonly page: SearchPage;
  readonly terms: readonly string[];
}) {
  return (
    <aside className="hidden w-100 shrink-0 flex-col gap-5 pt-3.5 xl:flex">
      {page.people.length === 0 ? null : (
        <SearchSideSection
          count={page.counts.people}
          label="People"
          onSeeAll={() => onType("people")}
        >
          {page.people.slice(0, SIDE_ROWS).map((member) => (
            <SearchPersonRow
              key={member.externalId}
              member={member}
              members={lookups.members}
            />
          ))}
        </SearchSideSection>
      )}
      {page.files.length === 0 ? null : (
        <SearchSideSection
          count={page.counts.files}
          label="Files"
          onSeeAll={() => onType("files")}
        >
          {page.files.slice(0, SIDE_ROWS).map((hit) => (
            <SearchFileRow
              hit={hit}
              key={hit.file.id}
              lookups={lookups}
              terms={terms}
            />
          ))}
        </SearchSideSection>
      )}
    </aside>
  );
}

export function SearchResults({
  lookups,
  onType,
  page,
  terms,
  type,
}: {
  readonly lookups: SearchLookups;
  readonly onType: (type: SearchType) => void;
  readonly page: SearchPage;
  readonly terms: readonly string[];
  readonly type: SearchType;
}) {
  const withSide = hasMessageResults(type);
  return (
    <div className="flex min-h-0 flex-1 gap-6 overflow-y-auto px-6 pb-6 [scrollbar-gutter:stable]">
      <div className="flex min-w-0 max-w-227.5 flex-1 flex-col">
        <MainList lookups={lookups} page={page} terms={terms} type={type} />
      </div>
      {withSide ? (
        <Side lookups={lookups} onType={onType} page={page} terms={terms} />
      ) : null}
    </div>
  );
}
