import type { SidebarRow, SidebarThreads } from "@avazal/schema/chat/api/read";
import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import { SidebarMenu } from "@avazal/ui/components/ui/sidebar/sidebar-menu";
import { useQuery } from "@tanstack/react-query";
import { useSavedBackend } from "@/chat/saved/saved-backend";
import { draftsQuery } from "@/chat/saved/saved-queries";
import type { ChatView } from "@/chat/view/chat-view";
import { useChatPreferences } from "@/chat/view/use-chat-preferences";
import {
  ActivityIcon,
  BookmarkIcon,
  CommentIcon,
  PaperPlaneIcon,
  ThreadsIcon,
} from "@/components/chat/chat-icons";
import { NewMessageNavRow } from "@/components/chat/new-message/new-message-nav-row";
import { SidebarNavRow } from "@/components/chat/sidebar/sidebar-nav-row";
import { rowsAttention } from "@/tabs/bar/tab-indicator";

export function ChatSidebarNav({
  rows,
  threads,
  view,
  workspaceId,
}: {
  readonly rows: readonly SidebarRow[];
  readonly threads: SidebarThreads;
  readonly view: ChatView;
  readonly workspaceId: ChatWorkspaceId;
}) {
  const { preferences } = useChatPreferences();
  const savedBackend = useSavedBackend();
  const drafts = useQuery(draftsQuery(workspaceId, savedBackend));
  return (
    <>
      <SidebarMenu className="gap-px px-2 pt-1.5 pb-2.5">
        <NewMessageNavRow />
        <SidebarNavRow
          active={
            view.kind === "activity" &&
            !(preferences.dmsTab && view.tab === "dms")
          }
          count={rowsAttention(rows)}
          icon={<ActivityIcon />}
          label="Activity"
          to={{ kind: "activity", tab: "unread" }}
        />
        <SidebarNavRow
          active={view.kind === "threads"}
          count={threads.mentions}
          icon={<ThreadsIcon />}
          label="Threads"
          to={{ kind: "threads" }}
          unread={threads.unread > 0}
        />
        <SidebarNavRow
          active={view.kind === "drafts"}
          count={drafts.data?.drafts.length ?? 0}
          icon={<PaperPlaneIcon />}
          label="Drafts & sent"
          to={{ kind: "drafts", tab: "drafts" }}
        />
        <SidebarNavRow
          active={view.kind === "later"}
          count={0}
          icon={<BookmarkIcon />}
          label="Later"
          note="Only in Avazal"
          to={{ kind: "later", state: "in_progress" }}
        />
        {preferences.dmsTab ? (
          <SidebarNavRow
            active={view.kind === "activity" && view.tab === "dms"}
            count={0}
            icon={<CommentIcon />}
            label="Direct messages"
            to={{ kind: "activity", tab: "dms" }}
          />
        ) : null}
      </SidebarMenu>
      <div className="mx-4 h-px shrink-0 bg-border-subtle" />
    </>
  );
}
