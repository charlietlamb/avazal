import type { ReactNode } from "react";
import type { ChatView } from "@/chat/view/chat-view";
import {
  BookmarkIcon,
  PaperPlaneIcon,
  SearchIcon,
} from "@/components/chat/chat-icons";
import { OwedIcon } from "@/components/chat/owed/owed-icon";
import { HuddleIcon } from "@/components/chat/surfaces/surface-icons";
import { BellMark } from "@/components/tabs/tab-icons";

type HomeKind = Exclude<ChatView["kind"], "conversation" | "search">;

interface HomeTab {
  readonly icon: ReactNode;
  readonly label: string;
  readonly to: ChatView;
}

const ACTIVITY: HomeTab = {
  icon: <BellMark />,
  label: "Notifications",
  to: { kind: "activity", tab: "unread" },
};

const HOME_TABS: Readonly<Record<HomeKind, HomeTab>> = {
  activity: ACTIVITY,
  directory: ACTIVITY,
  drafts: {
    icon: <PaperPlaneIcon />,
    label: "Drafts & sent",
    to: { kind: "drafts", tab: "drafts" },
  },
  owed: { icon: <OwedIcon />, label: "Owed", to: { kind: "owed" } },
  later: {
    icon: <BookmarkIcon />,
    label: "Later",
    to: { kind: "later", state: "in_progress" },
  },
  huddles: { icon: <HuddleIcon />, label: "Huddles", to: { kind: "huddles" } },
};

export const homeTab = (view: ChatView): HomeTab => {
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
