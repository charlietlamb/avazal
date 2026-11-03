import { Tabs } from "@avazal/ui/components/tabs";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { type ConversationPanel, panelSearch } from "@/chat/chat-view";
import { ConversationTabFace } from "@/components/chat/tabs/conversation-tab-face";
import { PRESS_NAVIGATE } from "@/lib/press-navigation";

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
          {...PRESS_NAVIGATE}
          onFocus={onIntent}
          onPointerDown={onIntent}
          onPointerEnter={onIntent}
          search={panelSearch(panel)}
          title={typeof children === "string" ? children : undefined}
          to="."
        />
      }
    >
      <ConversationTabFace count={count} icon={icon} panel={panel}>
        {children}
      </ConversationTabFace>
    </Tabs.Tab>
  );
}
