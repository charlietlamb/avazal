import { List } from "@avazal/ui/components/list/list";
import { ChatsIcon } from "@phosphor-icons/react";
import type { ChatData } from "@/chat/data/chat-data";
import { placeholderThreads, threadDays } from "@/chat/messages/thread-rows";
import { HomeBody } from "@/components/chat/home/home-body";
import { ListEmpty } from "@/components/chat/home/list-empty";
import { ListEnd } from "@/components/chat/home/list-end";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { ThreadRow } from "@/components/chat/threads/thread-row";

export function ThreadsList({ data }: { readonly data: ChatData }) {
  const { now } = useChatDirectory();
  const page = data.threads.data;
  const days = threadDays(page ?? placeholderThreads(now), now);
  return (
    <HomeBody
      empty={
        <ListEmpty
          description="Threads you followed elsewhere show up here after their next reply."
          glyph={ChatsIcon}
          title="No threads yet"
        />
      }
      failure={data.threads.failure}
      footer={<ListEnd onReach={data.moreThreads} />}
      isEmpty={days.length === 0}
      loading={page === null}
    >
      <List>
        {days.map((day) => (
          <List.Group key={day.key} label={day.label}>
            {day.items.map((row) => (
              <ThreadRow key={row.key} row={row} />
            ))}
          </List.Group>
        ))}
      </List>
    </HomeBody>
  );
}
