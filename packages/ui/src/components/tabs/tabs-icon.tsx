import { TabContext } from "@avazal/ui/lib/styles/navigation/tabs-styles";
import type { Icon } from "@phosphor-icons/react";
import { use } from "react";

export function TabsIcon({ icon: TabIcon }: { readonly icon: Icon }) {
  const active = use(TabContext);
  return <TabIcon aria-hidden="true" weight={active ? "fill" : "regular"} />;
}
