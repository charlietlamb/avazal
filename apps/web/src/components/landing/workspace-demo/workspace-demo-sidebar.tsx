import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import { SidebarItem } from "@avazal/ui/components/sidebar-item/sidebar-item";
import { SidebarSection } from "@avazal/ui/components/sidebar-section/sidebar-section";
import { SidebarMenu } from "@avazal/ui/components/ui/sidebar/sidebar-menu";
import { cn } from "@avazal/ui/lib/utils";
import { HashIcon } from "@/components/chat/chat-icons";
import { ComposeIcon, SearchIcon } from "@/components/icons/app-icons";
import { SidebarHead } from "@/components/shell/sidebar-head";

const SHARED = [
  "Stripe",
  "Autumn",
  "Linear",
  "Baseten",
  "Attio",
  "Notra",
  "Hoplite",
  "Capy",
];

export function WorkspaceDemoSidebar({
  dragging,
}: {
  readonly dragging: boolean;
}) {
  return (
    <aside className="hidden w-42 shrink-0 flex-col lg:flex xl:w-48">
      <SidebarHead title="Fernhouse">
        <IconButton aria-label="Search" look="header">
          <SearchIcon />
        </IconButton>
        <IconButton aria-label="New message" look="header">
          <ComposeIcon />
        </IconButton>
      </SidebarHead>
      <SidebarMenu className="min-h-0 overflow-hidden px-2">
        <SidebarSection label="Channels">
          {["general", "design", "eng"].map((name) => (
            <SidebarItem key={name}>
              <SidebarItem.Button
                active={name === "design"}
                className={cn(dragging && name === "eng" && "opacity-50")}
                render={<div />}
              >
                <SidebarItem.Icon>
                  <HashIcon />
                </SidebarItem.Icon>
                <SidebarItem.Label>{name}</SidebarItem.Label>
              </SidebarItem.Button>
            </SidebarItem>
          ))}
        </SidebarSection>
        <SidebarSection label="Shared channels">
          {SHARED.map((name) => (
            <SidebarItem key={name}>
              <SidebarItem.Button render={<div />}>
                <SidebarItem.Icon>
                  <img
                    alt=""
                    className="size-4 rounded-xs object-contain"
                    height={16}
                    src={`/landing/shared/${name.toLowerCase()}.svg`}
                    width={16}
                  />
                </SidebarItem.Icon>
                <SidebarItem.Label>{name.toLowerCase()}</SidebarItem.Label>
              </SidebarItem.Button>
            </SidebarItem>
          ))}
        </SidebarSection>
      </SidebarMenu>
    </aside>
  );
}
