import type { SidebarRow } from "@avazal/schema/chat-api";
import type { ChatWorkspaceId } from "@avazal/schema/chat-ids";
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@avazal/ui/components/ui/sidebar-menu";
import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { unreadTotal } from "@/chat/chat-directory";
import type { ChatView } from "@/chat/chat-view";
import { useSavedBackend } from "@/chat/saved-backend";
import { draftsQuery } from "@/chat/saved-queries";
import { useChatPreferences } from "@/chat/use-chat-preferences";
import { useChatDirectory } from "@/components/chat/chat-context";
import {
  ActivityIcon,
  BookmarkIcon,
  CommentIcon,
  PaperPlaneIcon,
  ThreadsIcon,
} from "@/components/chat/chat-icons";
import { ChatLink } from "@/components/chat/chat-link";
import { NewMessageNavRow } from "@/components/chat/new-message/new-message-nav-row";
import {
  FileOutlineIcon,
  HuddleIcon,
} from "@/components/chat/surfaces/surface-icons";
import { SIDEBAR_ITEM } from "@/components/mail/sidebar-nav-item";
import { SidebarSlot } from "@/components/mail/sidebar-slot";

function NavTrailing({
  count,
  live,
  note,
}: {
  readonly count: number;
  readonly live: boolean;
  readonly note: string | undefined;
}) {
  if (note !== undefined) {
    return (
      <span className="shrink-0 font-normal text-2xs text-ink-subtle leading-3.5">
        {note}
      </span>
    );
  }
  if (live) {
    return (
      <SidebarSlot>
        <span className="size-1.5 rounded-full bg-presence" />
        <span className="sr-only">Live now</span>
      </SidebarSlot>
    );
  }
  return <SidebarSlot>{count > 0 ? count : null}</SidebarSlot>;
}

function NavRow({
  active,
  count,
  icon,
  label,
  live = false,
  note,
  to,
}: {
  readonly active: boolean;
  readonly count: number;
  readonly icon: ReactNode;
  readonly label: string;
  readonly live?: boolean;
  readonly note?: string;
  readonly to: ChatView;
}) {
  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        className={SIDEBAR_ITEM}
        isActive={active}
        render={<ChatLink to={to} />}
      >
        <span className="flex w-3.5 shrink-0 justify-center">{icon}</span>
        <span className="flex-1 truncate">{label}</span>
        <NavTrailing count={count} live={live} note={note} />
      </SidebarMenuButton>
    </SidebarMenuItem>
  );
}

export function ChatSidebarNav({
  rows,
  view,
  workspaceId,
}: {
  readonly rows: readonly SidebarRow[];
  readonly view: ChatView;
  readonly workspaceId: ChatWorkspaceId;
}) {
  const { capabilities } = useChatDirectory();
  const { preferences } = useChatPreferences();
  const savedBackend = useSavedBackend();
  const drafts = useQuery(draftsQuery(workspaceId, savedBackend));
  return (
    <SidebarMenu className="gap-px px-2 pt-1.5 pb-2.5">
      <NewMessageNavRow />
      <NavRow
        active={
          view.kind === "activity" &&
          !(preferences.dmsTab && view.tab === "dms")
        }
        count={unreadTotal(rows)}
        icon={<ActivityIcon />}
        label="Activity"
        to={{ kind: "activity", tab: "all" }}
      />
      <NavRow
        active={view.kind === "threads"}
        count={0}
        icon={<ThreadsIcon />}
        label="Threads"
        to={{ kind: "threads" }}
      />
      <NavRow
        active={view.kind === "drafts"}
        count={drafts.data?.drafts.length ?? 0}
        icon={<PaperPlaneIcon />}
        label="Drafts & sent"
        to={{ kind: "drafts", tab: "drafts" }}
      />
      <NavRow
        active={view.kind === "files"}
        count={0}
        icon={<FileOutlineIcon />}
        label="Files"
        to={{ kind: "files" }}
      />
      {capabilities?.huddles ? (
        <NavRow
          active={view.kind === "huddles"}
          count={0}
          icon={<HuddleIcon />}
          label="Huddles"
          live={rows.some((row) => row.conversation.huddle !== null)}
          to={{ kind: "huddles" }}
        />
      ) : null}
      <NavRow
        active={view.kind === "later"}
        count={0}
        icon={<BookmarkIcon />}
        label="Later"
        note="Only in Avazal"
        to={{ kind: "later", state: "in_progress" }}
      />
      {preferences.dmsTab ? (
        <NavRow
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
