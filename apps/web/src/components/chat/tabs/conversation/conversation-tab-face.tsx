import { Tabs } from "@avazal/ui/components/tabs/tabs";
import type { ReactNode } from "react";

export function ConversationTabFace({
  children,
  icon,
}: {
  readonly children: ReactNode;
  readonly icon?: ReactNode;
}) {
  return (
    <>
      {icon}
      <Tabs.Label className="max-w-44 truncate">{children}</Tabs.Label>
    </>
  );
}
