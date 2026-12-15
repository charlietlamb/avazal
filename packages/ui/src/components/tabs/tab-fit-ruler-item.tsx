import { Tabs } from "@avazal/ui/components/tabs/tabs";
import type { ReactNode } from "react";

export function TabFitRulerItem({
  active = false,
  children,
  tabKey,
}: {
  readonly active?: boolean;
  readonly children: ReactNode;
  readonly tabKey: string;
}) {
  return (
    <Tabs.Tab active={active} data-tab-key={tabKey} render={<span />}>
      {children}
    </Tabs.Tab>
  );
}
