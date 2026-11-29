import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import { SidebarMenu } from "@avazal/ui/components/ui/sidebar/sidebar-menu";
import { useQuery } from "@tanstack/react-query";
import { useSavedBackend } from "@/chat/saved/saved-backend";
import { draftsQuery } from "@/chat/saved/saved-queries";
import type { ChatView } from "@/chat/view/chat-view";
import { useChatPreferences } from "@/chat/view/use-chat-preferences";
import {
  BookmarkIcon,
  CommentIcon,
  PaperPlaneIcon,
} from "@/components/chat/chat-icons";
import { OwedNavRow } from "@/components/chat/owed/owed-nav-row";
import { SidebarNavRow } from "@/components/chat/sidebar/sidebar-nav-row";
import { useWorkspaceFeatures } from "@/workspace-features/use-workspace-features";

export function ChatSidebarNav({
  view,
  workspaceId,
}: {
  readonly view: ChatView;
  readonly workspaceId: ChatWorkspaceId;
}) {
  const { preferences } = useChatPreferences();
  const { assistant } = useWorkspaceFeatures();
  const savedBackend = useSavedBackend();
  const drafts = useQuery(draftsQuery(workspaceId, savedBackend));
  return (
    <SidebarMenu className="gap-0 px-2">
      <SidebarNavRow
        active={view.kind === "drafts"}
        count={drafts.data?.drafts.length ?? 0}
        icon={<PaperPlaneIcon />}
        label="Drafts & sent"
        to={{ kind: "drafts", tab: "drafts" }}
      />
      {assistant ? <OwedNavRow view={view} /> : null}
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
  );
}
