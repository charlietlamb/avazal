import { usePaneScope } from "@avazal/ui/lib/state/pane-scope";
import { usePaneId } from "@/panes/pane-context";
import { closePane } from "@/panes/pane-store";

const CLOSE_TAB = new Set(["chat.closeTab", "thread.close"]);

export function usePaneCommandGate() {
  const scope = usePaneScope();
  const pane = usePaneId();
  return {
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
    ownsMenu: !scope.inPane,
  };
}
