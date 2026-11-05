import { SidePanelClose } from "@avazal/ui/components/side-panel/side-panel-close";
import { SidePanelDescription } from "@avazal/ui/components/side-panel/side-panel-description";
import { SidePanelHeader } from "@avazal/ui/components/side-panel/side-panel-header";
import { SidePanelRoot } from "@avazal/ui/components/side-panel/side-panel-root";
import { SidePanelTitle } from "@avazal/ui/components/side-panel/side-panel-title";

export const SidePanel = Object.assign(SidePanelRoot, {
  Close: SidePanelClose,
  Description: SidePanelDescription,
  Header: SidePanelHeader,
  Title: SidePanelTitle,
});
