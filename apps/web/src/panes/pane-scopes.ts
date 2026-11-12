import type { PaneScope } from "@avazal/ui/lib/state/pane-scope";
import { MAIN_PANE } from "@/panes/pane-layout";
import { focusedPane } from "@/panes/pane-store";

export const MAIN_SCOPE: PaneScope = {
  inPane: false,
  focused: () => focusedPane() === MAIN_PANE,
};

export const paneScope = (id: string): PaneScope => ({
  inPane: true,
  focused: () => focusedPane() === id,
});
