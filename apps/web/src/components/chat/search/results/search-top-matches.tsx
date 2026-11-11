import type { SearchPage } from "@avazal/schema/chat/api/search";
import { List } from "@avazal/ui/components/list/list";
import type { SearchLookups } from "@/chat/search/search-lookups";
import { SearchChannelRow } from "@/components/chat/search/results/search-channel-row";
import { SearchFileRow } from "@/components/chat/search/results/search-file-row";
import { SearchPersonRow } from "@/components/chat/search/results/search-person-row";

export function SearchTopMatches({
  lookups,
  page,
  terms,
}: {
  readonly lookups: SearchLookups;
  readonly page: SearchPage;
  readonly terms: readonly string[];
}) {
  const channels = page.channels.slice(0, 1);
  const people = page.people.slice(0, 1);
  const files = page.files.slice(0, 1);
  if (channels.length + people.length + files.length === 0) {
    return null;
  }
  return (
    <List.Group label="Top matches">
      {channels.map((conversation) => (
        <SearchChannelRow
          conversation={conversation}
          key={conversation.id}
          members={lookups.members}
          terms={terms}
        />
      ))}
      {people.map((member) => (
        <SearchPersonRow
          key={member.externalId}
          member={member}
          members={lookups.members}
          terms={terms}
        />
      ))}
      {files.map((hit) => (
        <SearchFileRow
          hit={hit}
          key={hit.file.id}
          lookups={lookups}
          terms={terms}
        />
      ))}
    </List.Group>
  );
}
