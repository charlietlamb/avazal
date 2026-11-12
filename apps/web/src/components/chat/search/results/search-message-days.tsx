import type { MessageHit } from "@avazal/schema/chat/api/search";
import { List } from "@avazal/ui/components/list/list";
import { searchDays } from "@/chat/search/search-days";
import type { SearchLookups } from "@/chat/search/search-lookups";
import { SearchMessageRow } from "@/components/chat/search/results/search-message-row";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

export function SearchMessageDays({
  hits,
  lookups,
  terms,
}: {
  readonly hits: readonly MessageHit[];
  readonly lookups: SearchLookups;
  readonly terms: readonly string[];
}) {
  const { now } = useChatDirectory();
  return searchDays(hits, (hit) => hit.message.sentAt, now).map((day) => (
    <List.Group key={day.label} label={day.label}>
      {day.items.map((hit) => (
        <SearchMessageRow
          conversation={lookups.conversations.get(hit.message.conversationId)}
          key={`${hit.message.conversationId}:${hit.message.id}`}
          members={lookups.members}
          message={hit.message}
          terms={terms}
        />
      ))}
    </List.Group>
  ));
}
