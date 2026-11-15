import { Tabs } from "@avazal/ui/components/tabs/tabs";
import type { Icon } from "@phosphor-icons/react";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { panelSearch } from "@/chat/search/chat-search-patches";
import type { ConversationPanel } from "@/chat/view/chat-view";
import { ConversationTabFace } from "@/components/chat/tabs/conversation/conversation-tab-face";
import { PRESS_NAVIGATE } from "@/lib/input/press-navigation";

export function ConversationTab({
  active,
  children,
  icon,
  onIntent,
  panel,
}: {
  readonly active: boolean;
  readonly children: ReactNode;
  readonly icon?: Icon;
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
      <ConversationTabFace icon={icon}>{children}</ConversationTabFace>
    </Tabs.Tab>
  );
}
