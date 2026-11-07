import { HeaderBar } from "@avazal/ui/components/header-bar/header-bar";
import { SidePaneBody } from "@avazal/ui/components/side-pane/side-pane-body";
import { SidePaneLayout } from "@avazal/ui/components/side-pane/side-pane-layout";
import { SidePaneRoot } from "@avazal/ui/components/side-pane/side-pane-root";

export const SidePane = Object.assign(SidePaneRoot, {
  Body: SidePaneBody,
  Layout: SidePaneLayout,
  Header: HeaderBar,
});
