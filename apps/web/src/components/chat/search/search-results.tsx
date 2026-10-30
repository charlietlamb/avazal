import type { SearchPage, SearchType } from "@avazal/schema/chat-search-api";
import { EmptyState } from "@avazal/ui/components/empty-state";
import { List } from "@avazal/ui/components/list";
import { providerNote } from "@/chat/search-format";
import type { SearchLookups } from "@/chat/search-lookups";
import { useChatDirectory } from "@/components/chat/chat-context";
import { HomeBody } from "@/components/chat/home/home-body";
import { SearchChannelRow } from "@/components/chat/search/search-channel-row";
import { SearchFileRow } from "@/components/chat/search/search-file-row";
import { SearchMessageRow } from "@/components/chat/search/search-message-row";
import { SearchPersonRow } from "@/components/chat/search/search-person-row";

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

function Rows({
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
  switch (type) {
    case "messages":
    case "dms":
      return page.messages.map((hit) => (
        <SearchMessageRow
          conversation={lookups.conversations.get(hit.message.conversationId)}
          key={`${hit.message.conversationId}:${hit.message.id}`}
          members={lookups.members}
          message={hit.message}
          terms={terms}
        />
      ));
    case "people":
      return page.people.map((member) => (
        <SearchPersonRow
          key={member.externalId}
          member={member}
          members={lookups.members}
          terms={terms}
        />
      ));
    case "channels":
      return page.channels.map((conversation) => (
        <SearchChannelRow
          conversation={conversation}
          key={conversation.id}
          members={lookups.members}
          terms={terms}
        />
      ));
    default:
      return page.files.map((hit) => (
        <SearchFileRow
          hit={hit}
          key={hit.file.id}
          lookups={lookups}
          terms={terms}
        />
      ));
  }
}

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
  const { capabilities } = useChatDirectory();
  const withSide = hasMessageResults(type);
  const people = withSide ? page.people.slice(0, SIDE_ROWS) : [];
  const files = withSide ? page.files.slice(0, SIDE_ROWS) : [];
  return (
    <HomeBody
      empty={
        <EmptyState variant="list">
          <EmptyState.Content>
            <EmptyState.Title>{EMPTY_TITLE[type]}</EmptyState.Title>
            <EmptyState.Description>{KIND_EMPTY_COPY}</EmptyState.Description>
          </EmptyState.Content>
        </EmptyState>
      }
      footer={
        withSide ? (
          <p className="px-3 pt-3.5 text-2xs text-ink-subtle">
            {providerNote(page.provider, capabilities?.linkOut?.label ?? null)}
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
