import { usePaneScope } from "@avazal/ui/lib/state/pane-scope";
import { usePaneId } from "@/panes/pane-context";
import { closePane } from "@/panes/pane-store";

/* Desktop menu ids that close the current tab; inside a pane they close the pane. */
const CLOSE_TAB = new Set(["chat.closeTab", "thread.close"]);

/* Desktop menu commands reach every mounted surface; only the focused one acts. */
export function usePaneCommandGate() {
  const scope = usePaneScope();
  const pane = usePaneId();
  return {
    /* True when the command is spoken for and the surface should ignore it. */
    claims: (id: string) => {
      if (!scope.focused()) {
        return true;
      }
      if (pane !== null && CLOSE_TAB.has(id)) {
        closePane(pane);
        return true;
      }
      return false;
    },
    /* Panes leave the native menu to the main surface. */
    ownsMenu: !scope.inPane,
  };
}
