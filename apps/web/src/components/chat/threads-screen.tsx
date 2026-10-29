import type { ThreadsPage } from "@avazal/schema/chat-api";
import { EmptyState } from "@avazal/ui/components/empty-state";
import { HeaderBar } from "@avazal/ui/components/header-bar";
import { List } from "@avazal/ui/components/list";
import { ArrowElbowDownRightIcon, ChatsIcon } from "@phosphor-icons/react";
import type { LoadFailure } from "@/chat/chat-data";
import {
  placeholderThreads,
  threadDays,
  withNewReplies,
} from "@/chat/thread-rows";
import { useChatDirectory } from "@/components/chat/chat-context";
import { HomeBody } from "@/components/chat/home/home-body";
import { HomeHeader } from "@/components/chat/home/home-header";
import { HomeScreen } from "@/components/chat/home/home-screen";
import { HomeTab } from "@/components/chat/home/home-tab";
import { HomeTabs } from "@/components/chat/home/home-tabs";
import { ThreadRow } from "@/components/chat/thread-row";

export function ThreadsScreen({
  loading,
  failure,
  page,
}: {
  readonly loading: boolean;
  readonly failure?: LoadFailure | null;
  readonly page: ThreadsPage;
}) {
  const { now } = useChatDirectory();
  const days = threadDays(loading ? placeholderThreads(now) : page, now);
  return (
    <HomeScreen>
      <HomeHeader
        icon={ArrowElbowDownRightIcon}
        tabs={
          <HeaderBar
            className="no-scrollbar h-auto gap-2.5 overflow-x-auto overflow-y-hidden"
            size="sm"
          >
            <HomeTabs label="Threads">
              <HomeTab
                active
                count={loading ? null : withNewReplies(page)}
                icon={ChatsIcon}
                to={{ kind: "threads" }}
              >
                Following
              </HomeTab>
            </HomeTabs>
          </HeaderBar>
        }
        title="Threads"
      />
      <HomeBody
        empty={
          <EmptyState variant="list">
            <EmptyState.Content>
              <EmptyState.Title>No threads yet</EmptyState.Title>
              <EmptyState.Description>
                Threads you followed elsewhere show up here after their next
                reply.
              </EmptyState.Description>
            </EmptyState.Content>
          </EmptyState>
        }
        failure={failure}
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
