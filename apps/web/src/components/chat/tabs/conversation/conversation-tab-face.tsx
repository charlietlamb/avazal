import { Tabs } from "@avazal/ui/components/tabs/tabs";
import type { ReactNode } from "react";

export function ConversationTabFace({
  children,
}: {
  readonly children: ReactNode;
}) {
  return <Tabs.Label className="max-w-44 truncate">{children}</Tabs.Label>;
}
