import { useCommandKeys } from "@/keyboard/use-command-keys";
import {
  focusedPane,
  paneLayout,
  stepPaneFocus,
  toggleZoom,
} from "@/panes/pane-store";

const zoom = () => {
  if (paneLayout().columns.length === 0) {
    return false;
  }
  toggleZoom(focusedPane());
  return true;
};

export function PaneKeys(): null {
  useCommandKeys(
    {
      "pane.focusNext": () => stepPaneFocus(1),
      "pane.focusPrev": () => stepPaneFocus(-1),
      "pane.zoom": zoom,
    },
    { anyPane: true, capture: true, stop: true }
  );
  return null;
}
