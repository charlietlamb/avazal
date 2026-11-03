import { Tabs } from "@avazal/ui/components/tabs";
import type { ReactNode } from "react";
import type { ConversationPanel } from "@/chat/chat-view";

export function ConversationTabFace({
  children,
  count = null,
  icon,
  panel,
}: {
  readonly children: ReactNode;
  readonly count?: number | null;
  readonly icon?: ReactNode;
  readonly panel: ConversationPanel;
}) {
  return (
    <>
      {icon}
      <Tabs.Label className="max-w-44 truncate">{children}</Tabs.Label>
      {panel.kind === "pins" ? (
        <Tabs.Count className="shrink-0">{count ?? " "}</Tabs.Count>
      ) : null}
    </>
  );
}
