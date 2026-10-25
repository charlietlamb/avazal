import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import type { ChatView } from "@/chat/chat-view";
import {
  ActivityIcon,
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

type HomeKind = Exclude<ChatView["kind"], "conversation" | "search">;

interface HomeTab {
  readonly icon: ReactNode;
  readonly label: string;
  readonly to: ChatView;
}

const ACTIVITY: HomeTab = {
  icon: <ActivityIcon />,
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
  return (
    <ChatLink
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex h-7 shrink-0 items-center gap-2 rounded-md bg-tab pr-2.5 pl-2 text-ink-muted text-label leading-4 outline-none transition-surface hover:text-ink-secondary focus-visible:ring-2 focus-visible:ring-ring/30 [&_svg]:text-ink-faint",
        active &&
          "bg-tab-active text-ink shadow-panel ring-1 ring-tab-edge ring-inset hover:text-ink [&_svg]:text-ink"
      )}
      to={tab.to}
    >
      {tab.icon}
      <span className="max-w-45 truncate">{tab.label}</span>
    </ChatLink>
  );
}
