import { Tabs } from "@avazal/ui/components/tabs/tabs";
import type { Icon } from "@phosphor-icons/react";
import type { ReactNode } from "react";

export function ConversationTabFace({
  children,
  icon,
}: {
  readonly children: ReactNode;
  readonly icon?: Icon;
}) {
  return (
    <>
      {icon === undefined ? null : <Tabs.Icon icon={icon} />}
      <Tabs.Label className="max-w-44 truncate">{children}</Tabs.Label>
    </>
  );
}
