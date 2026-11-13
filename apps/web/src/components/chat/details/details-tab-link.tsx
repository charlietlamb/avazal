import { Tabs } from "@avazal/ui/components/tabs/tabs";
import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import {
  GearIcon,
  type Icon,
  InfoIcon,
  LightningIcon,
  RobotIcon,
  UsersIcon,
} from "@phosphor-icons/react";
import { Link } from "@tanstack/react-router";
import { detailsSearch } from "@/chat/search/chat-search-patches";
import type { DetailsTab } from "@/chat/view/chat-view";

const TAB_ICONS: Record<DetailsTab, Icon> = {
  about: InfoIcon,
  members: UsersIcon,
  settings: GearIcon,
  apps: RobotIcon,
  automations: LightningIcon,
};

export function DetailsTabLink({
  active,
  count,
  label,
  tab,
}: {
  readonly active: boolean;
  readonly count?: number | null;
  readonly label: string;
  readonly tab: DetailsTab;
}) {
  const TabIcon = TAB_ICONS[tab];
  return (
    <Tabs.Tab
      active={active}
      className={cn(
        "shrink-0",
        FOCUS_RING,
        !active && "hover:text-ink-secondary focus-visible:text-ink-faint"
      )}
      render={<Link replace search={detailsSearch(tab)} to="." />}
    >
      <TabIcon aria-hidden="true" weight="regular" />
      <Tabs.Label>{label}</Tabs.Label>
      {count === undefined || count === null ? null : (
        <Tabs.Count>{count}</Tabs.Count>
      )}
    </Tabs.Tab>
  );
}
