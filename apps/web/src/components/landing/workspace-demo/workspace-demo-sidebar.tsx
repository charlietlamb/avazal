import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import { RailFrame } from "@avazal/ui/components/rail-frame/rail-frame";
import { SidebarItem } from "@avazal/ui/components/sidebar-item/sidebar-item";
import { SidebarSection } from "@avazal/ui/components/sidebar-section/sidebar-section";
import { SidebarMenu } from "@avazal/ui/components/ui/sidebar/sidebar-menu";
import { groupRuns } from "@/agents/run-sections";
import { AgentsNav } from "@/components/agents/sidebar/agents-nav";
import { AgentsSidebarHead } from "@/components/agents/sidebar/agents-sidebar-head";
import { RunSection } from "@/components/agents/sidebar/run-section";
import { HashIcon } from "@/components/chat/chat-icons";
import {
  RailAgentsIcon,
  RailBellIcon,
  RailCalendarIcon,
  RailFileIcon,
  RailHomeIcon,
  RailMailIcon,
  RailMoonIcon,
} from "@/components/chat/rail/rail-icons";
import { ComposeIcon, SearchIcon } from "@/components/icons/app-icons";
import { YOU } from "@/components/landing/demo/demo-people";
import { DemoWorkspaceMark } from "@/components/landing/demo/demo-workspace-mark";
import type { DemoRun } from "@/components/landing/workspace-demo/workspace-demo-runs";
import { SidebarHead } from "@/components/shell/sidebar-head";
import { PersonAvatar } from "@/ledger/components/person-avatar/person-avatar";

const noop = () => undefined;

function DemoRail({ chat }: { readonly chat: boolean }) {
  const tiles = [
    { id: "chat", icon: <RailHomeIcon filled={chat} />, active: chat },
    { id: "notifications", icon: <RailBellIcon filled={false} /> },
    { id: "mail", icon: <RailMailIcon /> },
    { id: "calendar", icon: <RailCalendarIcon day={12} /> },
    { id: "files", icon: <RailFileIcon /> },
    { id: "agents", icon: <RailAgentsIcon />, active: !chat },
  ];
  return (
    <div className="hidden sm:flex">
      <RailFrame>
        <RailFrame.Head>
          <DemoWorkspaceMark />
        </RailFrame.Head>
        <RailFrame.Tiles>
          {tiles.map(({ id, icon, active }) => (
            <RailFrame.Tile active={active === true} key={id} render={<div />}>
              {icon}
            </RailFrame.Tile>
          ))}
        </RailFrame.Tiles>
        <RailFrame.Foot>
          <RailFrame.Button aria-label="Toggle theme">
            <RailMoonIcon />
          </RailFrame.Button>
          <PersonAvatar person={YOU} />
        </RailFrame.Foot>
      </RailFrame>
    </div>
  );
}

function ChannelList({ channel }: { readonly channel: string }) {
  return (
    <>
      <SidebarHead title="Fernhouse">
        <IconButton aria-label="Search" look="header">
          <SearchIcon />
        </IconButton>
        <IconButton aria-label="New message" look="header">
          <ComposeIcon />
        </IconButton>
      </SidebarHead>
      <SidebarMenu className="px-2">
        <SidebarSection label="Channels">
          {["general", "engineering", "launch"].map((name) => (
            <SidebarItem key={name}>
              <SidebarItem.Button active={name === channel} render={<div />}>
                <SidebarItem.Icon>
                  <HashIcon />
                </SidebarItem.Icon>
                <SidebarItem.Label>{name}</SidebarItem.Label>
              </SidebarItem.Button>
            </SidebarItem>
          ))}
        </SidebarSection>
      </SidebarMenu>
    </>
  );
}

export function WorkspaceDemoSidebar({
  channel,
  domains,
  tls,
  focus,
}: {
  readonly channel: "engineering" | "launch" | null;
  readonly domains: DemoRun;
  readonly tls: DemoRun;
  readonly focus: "domains" | "tls";
}) {
  const sections = groupRuns([domains.run, tls.run]);
  return (
    <>
      <DemoRail chat={channel !== null} />
      <aside className="hidden w-44 shrink-0 flex-col lg:flex xl:w-54">
        {channel === null ? (
          <>
            <AgentsSidebarHead filtering={false} onToggleFilter={noop} />
            <div className="px-2">
              <AgentsNav agents={2} canStart onNewRun={noop} toFix={0} />
              {sections.map((section) => (
                <RunSection
                  key={section.id}
                  onSelect={noop}
                  section={section}
                  selectedId={(focus === "tls" ? tls : domains).run.id}
                />
              ))}
            </div>
          </>
        ) : (
          <ChannelList channel={channel} />
        )}
      </aside>
    </>
  );
}
