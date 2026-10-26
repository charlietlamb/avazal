import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import type { ChatView } from "@/chat/chat-view";
import {
  BookmarkIcon,
  PaperPlaneIcon,
  SearchIcon,
  ThreadsIcon,
} from "@/components/chat/chat-icons";
import { ChatLink } from "@/components/chat/chat-link";
import {
  FileOutlineIcon,
  HuddleIcon,
} from "@/components/chat/surfaces/surface-icons";
import { TabFace } from "@/components/tabs/tab-face";
import { BellMark } from "@/components/tabs/tab-icons";
import { TabSlot } from "@/components/tabs/tab-slot";
import { ACTIVE_TAB, INDICATOR_TONE, TAB } from "@/components/tabs/tab-styles";
import { useChatUnread } from "@/tabs/use-chat-unread";

const NO_WORKSPACES = [] as const;

type HomeKind = Exclude<ChatView["kind"], "conversation" | "search">;

interface HomeTab {
  readonly icon: ReactNode;
  readonly label: string;
  readonly to: ChatView;
}

const ACTIVITY: HomeTab = {
  icon: <BellMark />,
  label: "Activity",
  to: { kind: "activity", tab: "all" },
};

const HOME_TABS: Readonly<Record<HomeKind, HomeTab>> = {
  activity: ACTIVITY,
  directory: ACTIVITY,
  threads: { icon: <ThreadsIcon />, label: "Threads", to: { kind: "threads" } },
  drafts: {
    icon: <PaperPlaneIcon />,
    label: "Drafts & sent",
    to: { kind: "drafts", tab: "drafts" },
  },
  later: {
    icon: <BookmarkIcon />,
    label: "Later",
    to: { kind: "later", state: "in_progress" },
  },
  files: { icon: <FileOutlineIcon />, label: "Files", to: { kind: "files" } },
  huddles: { icon: <HuddleIcon />, label: "Huddles", to: { kind: "huddles" } },
};

const homeTab = (view: ChatView): HomeTab => {
  switch (view.kind) {
    case "conversation":
      return ACTIVITY;
    case "search":
      return {
        icon: <SearchIcon />,
        label: view.query.trim() === "" ? "Search" : view.query,
        to: view,
      };
    default:
      return HOME_TABS[view.kind];
  }
};

export function ChatHomeTab({ view }: { readonly view: ChatView }) {
  const active = view.kind !== "conversation";
  const tab = homeTab(view);
  const { activity } = useChatUnread(NO_WORKSPACES);
  return (
    <ChatLink
      aria-current={active ? "page" : undefined}
      className={cn(
        TAB,
        "shrink-0",
        active && ACTIVE_TAB,
        activity && INDICATOR_TONE[activity.kind]
      )}
      data-design="home-tab"
      to={tab.to}
    >
      <TabFace active={active} mark={tab.icon} title={tab.label} />
      <TabSlot active={active} indicator={activity} />
    </ChatLink>
  );
}
