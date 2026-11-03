import { Tabs } from "@avazal/ui/components/tabs";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { type ConversationPanel, panelSearch } from "@/chat/chat-view";

export function ConversationTab({
  active,
  children,
  icon,
  onIntent,
  panel,
}: {
  readonly active: boolean;
  readonly children: ReactNode;
  readonly icon?: ReactNode;
  readonly onIntent?: () => void;
  readonly panel: ConversationPanel;
}) {
  return (
    <Tabs.Tab
      active={active}
      render={
        <Link
          onFocus={onIntent}
          onPointerDown={onIntent}
          onPointerEnter={onIntent}
          search={panelSearch(panel)}
          to="."
        />
      }
    >
      {icon}
      <Tabs.Label>{children}</Tabs.Label>
    </Tabs.Tab>
  );
}
