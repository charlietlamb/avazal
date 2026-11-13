import type { RecentPlace } from "@/command-menu/recent/recent-places";
import type { RailSpace } from "@/components/shell/rail/rail-spaces";
import { type TabGroup, tabGroup } from "@/tabs/bar/tab-group";

const SPACE_OF: Readonly<Record<TabGroup, RailSpace | undefined>> = {
  Chat: "chat",
  Mail: "mail",
  Calendar: "calendar",
  Files: "files",
  Agents: "agents",
  Settings: undefined,
};

export const recentPlaceSpace = (place: RecentPlace) =>
  SPACE_OF[tabGroup(place)];
