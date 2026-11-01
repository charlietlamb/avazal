import { Tabs } from "@avazal/ui/components/tabs";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { type ConversationPanel, panelSearch } from "@/chat/chat-view";

export function ConversationTab({
  active,
  children,
  count = null,
  icon,
  onIntent,
  panel,
}: {
  readonly active: boolean;
  readonly children: ReactNode;
  readonly count?: number | null;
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
          title={typeof children === "string" ? children : undefined}
          to="."
        />
      }
    >
      {icon}
      <Tabs.Label className="max-w-44 truncate">{children}</Tabs.Label>
      {panel.kind === "pins" ? (
        <Tabs.Count className="shrink-0">{count ?? "\u00a0"}</Tabs.Count>
      ) : null}
    </Tabs.Tab>
  );
}
