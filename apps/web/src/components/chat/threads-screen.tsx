import type { ThreadsPage } from "@avazal/schema/chat-api";
import { List } from "@avazal/ui/components/list";
import {
  placeholderThreads,
  threadDays,
  withNewReplies,
} from "@/chat/thread-rows";
import { useChatDirectory } from "@/components/chat/chat-context";
import { HeaderActions } from "@/components/chat/header-actions";
import { HeaderNote } from "@/components/chat/header-bar";
import { HomeBody } from "@/components/chat/home/home-body";
import { HomeHeader, HomeTitle } from "@/components/chat/home/home-header";
import { HomeScreen } from "@/components/chat/home/home-screen";
import { ListEmpty } from "@/components/chat/home/list-empty";
import { ListFootnote } from "@/components/chat/home/list-footnote";
import { ThreadRow } from "@/components/chat/thread-row";

const noteOf = (page: ThreadsPage, loading: boolean): string => {
  const fresh = withNewReplies(page);
  return loading || fresh === 0
    ? "Threads you follow"
    : `Threads you follow · ${fresh} with new replies`;
};

export function ThreadsScreen({
  loading,
  page,
}: {
  readonly loading: boolean;
  readonly page: ThreadsPage;
}) {
  const { now } = useChatDirectory();
  const days = threadDays(loading ? placeholderThreads(now) : page, now);
  return (
    <HomeScreen>
      <HomeHeader>
        <HomeTitle>Threads</HomeTitle>
        <HeaderNote>{noteOf(page, loading)}</HeaderNote>
        <HeaderActions label="Threads options" more={false} />
      </HomeHeader>
      <HomeBody
        empty={
          <ListEmpty
            description="Threads you followed elsewhere show up here after their next reply."
            title="No threads yet"
          />
        }
        footer={
          <ListFootnote
            trailing={
              <span className="shrink-0 text-2xs text-ink-subtle leading-3.5">
                Only in Avazal
              </span>
            }
          >
            Following and unfollowing
          </ListFootnote>
        }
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
