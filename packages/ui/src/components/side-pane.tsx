import { HeaderBar } from "@avazal/ui/components/header-bar";
import { SidePaneBody } from "@avazal/ui/components/side-pane/side-pane-body";
import { SidePaneRoot } from "@avazal/ui/components/side-pane/side-pane-root";

export const SidePane = Object.assign(SidePaneRoot, {
  Body: SidePaneBody,
  Header: HeaderBar,
});
