import { Tabs } from "@avazal/ui/components/tabs";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { type ConversationPanel, panelSearch } from "@/chat/chat-view";

export function ConversationTab({
  active,
  children,
  count = null,
  icon,
  panel,
}: {
  readonly active: boolean;
  readonly children: ReactNode;
  readonly count?: number | null;
  readonly icon?: ReactNode;
  readonly panel: ConversationPanel;
}) {
  return (
    <Tabs.Tab
      active={active}
      render={<Link search={panelSearch(panel)} to="." />}
    >
      {icon}
      <Tabs.Label>{children}</Tabs.Label>
      {panel.kind === "pins" ? (
        <Tabs.Count className="w-5 shrink-0 text-right">
          {count ?? "\u00a0"}
        </Tabs.Count>
      ) : null}
    </Tabs.Tab>
  );
}
