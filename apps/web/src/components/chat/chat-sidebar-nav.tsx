import type { SidebarRow } from "@avazal/schema/chat/api/read";
import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import { SidebarMenu } from "@avazal/ui/components/ui/sidebar/sidebar-menu";
import { useQuery } from "@tanstack/react-query";
import { unreadTotal } from "@/chat/chat-directory";
import type { ChatView } from "@/chat/chat-view";
import { useSavedBackend } from "@/chat/saved-backend";
import { draftsQuery } from "@/chat/saved-queries";
import { useChatPreferences } from "@/chat/use-chat-preferences";
import {
  ActivityIcon,
  BookmarkIcon,
  CommentIcon,
  PaperPlaneIcon,
  ThreadsIcon,
} from "@/components/chat/chat-icons";
import { NewMessageNavRow } from "@/components/chat/new-message/new-message-nav-row";
import { SidebarNavRow } from "@/components/chat/sidebar-nav-row";

export function ChatSidebarNav({
  rows,
  view,
  workspaceId,
}: {
  readonly rows: readonly SidebarRow[];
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
          count={unreadTotal(rows)}
          icon={<ActivityIcon />}
          label="Activity"
          to={{ kind: "activity", tab: "all" }}
        />
        <SidebarNavRow
          active={view.kind === "threads"}
          count={0}
          icon={<ThreadsIcon />}
          label="Threads"
          to={{ kind: "threads" }}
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
