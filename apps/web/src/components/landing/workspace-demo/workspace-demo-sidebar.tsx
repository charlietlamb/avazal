import { RailFrame } from "@avazal/ui/components/rail-frame/rail-frame";
import { SidebarItem } from "@avazal/ui/components/sidebar-item/sidebar-item";
import { SidebarMenu } from "@avazal/ui/components/ui/sidebar/sidebar-menu";
import {
  CaretDownIcon,
  HashIcon,
  MagnifyingGlassIcon,
} from "@phosphor-icons/react";
import {
  RailAgentsIcon,
  RailBellIcon,
  RailCalendarIcon,
  RailFileIcon,
  RailHomeIcon,
  RailMailIcon,
} from "@/components/chat/rail/rail-icons";
import { YOU } from "@/components/landing/demo/demo-people";
import {
  type DemoSource,
  DemoSourceIcon,
} from "@/components/landing/demo/demo-source";
import { DemoWorkspaceMark } from "@/components/landing/demo/demo-workspace-mark";
import { PersonAvatar } from "@/ledger/components/person-avatar/person-avatar";

const SOURCES = [
  ["slack", "Slack"],
  ["gmail", "Gmail"],
  ["github", "GitHub"],
  ["linear", "Linear"],
  ["stripe", "Stripe"],
  ["granola", "Granola"],
] as const satisfies readonly (readonly [DemoSource, string])[];

export function WorkspaceDemoSidebar({
  channel,
}: {
  readonly channel: boolean;
}) {
  return (
    <div className="hidden shrink-0 md:flex">
      <RailFrame className="hidden border-border-subtle border-r pt-0 xl:flex">
        <RailFrame.Head>
          <DemoWorkspaceMark />
        </RailFrame.Head>
        <RailFrame.Tiles>
          <RailFrame.Tile active={channel} render={<div />}>
            <RailHomeIcon filled={channel} />
          </RailFrame.Tile>
          <RailFrame.Tile active={false} render={<div />}>
            <RailBellIcon filled={false} />
          </RailFrame.Tile>
          <RailFrame.Tile active={false} render={<div />}>
            <RailMailIcon />
          </RailFrame.Tile>
          <RailFrame.Tile active={false} render={<div />}>
            <RailCalendarIcon day={12} />
          </RailFrame.Tile>
          <RailFrame.Tile active={false} render={<div />}>
            <RailFileIcon />
          </RailFrame.Tile>
          <RailFrame.Tile active={!channel} render={<div />}>
            <RailAgentsIcon />
          </RailFrame.Tile>
        </RailFrame.Tiles>
        <RailFrame.Foot>
          <PersonAvatar person={YOU} />
        </RailFrame.Foot>
      </RailFrame>
      <div className="flex w-43 flex-col px-2 xl:w-49">
        <div className="flex h-9 items-center gap-2 px-2">
          <span className="xl:hidden">
            <DemoWorkspaceMark />
          </span>
          <span className="truncate font-semibold text-ink text-label">
            Fernhouse
          </span>
          <CaretDownIcon className="size-2.5 text-icon" />
          <MagnifyingGlassIcon className="ml-auto size-3.5 shrink-0 text-icon" />
        </div>
        <SidebarMenu className="mt-2">
          {["launch", "engineering", "customer-feedback"].map((name) => (
            <SidebarItem key={name}>
              <SidebarItem.Button
                active={channel && name === "launch"}
                className="h-7"
                render={<div />}
              >
                <SidebarItem.Icon>
                  <HashIcon />
                </SidebarItem.Icon>
                <SidebarItem.Label>{name}</SidebarItem.Label>
              </SidebarItem.Button>
            </SidebarItem>
          ))}
        </SidebarMenu>
        <div className="mt-5 px-2 pb-1 font-medium text-ink-muted text-xs">
          Connected
        </div>
        <SidebarMenu>
          {SOURCES.map(([kind, label]) => (
            <SidebarItem key={kind}>
              <SidebarItem.Button className="h-7" render={<div />}>
                <SidebarItem.Icon>
                  <DemoSourceIcon kind={kind} size={14} />
                </SidebarItem.Icon>
                <SidebarItem.Label>{label}</SidebarItem.Label>
              </SidebarItem.Button>
            </SidebarItem>
          ))}
        </SidebarMenu>
      </div>
    </div>
  );
}
