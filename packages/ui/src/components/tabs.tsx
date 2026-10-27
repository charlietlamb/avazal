import { TabsCount } from "@avazal/ui/components/tabs/tabs-count";
import { TabsLabel } from "@avazal/ui/components/tabs/tabs-label";
import { TabsRoot } from "@avazal/ui/components/tabs/tabs-root";
import { TabsTab } from "@avazal/ui/components/tabs/tabs-tab";

export const Tabs = Object.assign(TabsRoot, {
  Count: TabsCount,
  Label: TabsLabel,
  Tab: TabsTab,
});
