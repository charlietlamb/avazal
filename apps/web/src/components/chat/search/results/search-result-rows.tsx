import type { SearchPage, SearchType } from "@avazal/schema/chat/api/search";
import type { SearchLookups } from "@/chat/search/search-lookups";
import { SearchChannelRow } from "@/components/chat/search/results/search-channel-row";
import { SearchFileRow } from "@/components/chat/search/results/search-file-row";
import { SearchMessageRow } from "@/components/chat/search/results/search-message-row";
import { SearchPersonRow } from "@/components/chat/search/results/search-person-row";

export function Rows({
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
