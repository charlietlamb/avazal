import type { ThreadsPage } from "@avazal/schema/chat/api/read";
import { List } from "@avazal/ui/components/list/list";
import { ArrowElbowDownRightIcon, ChatsIcon } from "@phosphor-icons/react";
import type { LoadFailure } from "@/chat/data/chat-data";
import {
  placeholderThreads,
  threadDays,
  withNewReplies,
} from "@/chat/messages/thread-rows";
import { HomeBody } from "@/components/chat/home/home-body";
import { HomeHeader } from "@/components/chat/home/home-header";
import { HomeScreen } from "@/components/chat/home/home-screen";
import { HomeTab } from "@/components/chat/home/home-tab";
import { HomeTabBar } from "@/components/chat/home/home-tab-bar";
import { ListEmpty } from "@/components/chat/home/list-empty";
import { ListEnd } from "@/components/chat/home/list-end";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { ThreadRow } from "@/components/chat/threads/thread-row";

export function ThreadsScreen({
  loading,
  failure,
  onMore,
  page,
}: {
  readonly loading: boolean;
  readonly failure?: LoadFailure | null;
  readonly onMore: (() => void) | null;
  readonly page: ThreadsPage;
}) {
  const { now } = useChatDirectory();
  const days = threadDays(loading ? placeholderThreads(now) : page, now);
  return (
    <HomeScreen>
      <HomeHeader
        icon={ArrowElbowDownRightIcon}
        tabs={
          <HomeTabBar label="Threads">
            <HomeTab
              active
              count={loading ? null : withNewReplies(page)}
              icon={ChatsIcon}
              to={{ kind: "threads" }}
            >
              Following
            </HomeTab>
          </HomeTabBar>
        }
        title="Threads"
      />
      <HomeBody
        empty={
          <ListEmpty
            description="Threads you followed elsewhere show up here after their next reply."
            title="No threads yet"
          />
        }
        failure={failure}
        footer={<ListEnd onReach={onMore} />}
        isEmpty={days.length === 0}
        loading={loading}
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
    </HomeScreen>
  );
}
