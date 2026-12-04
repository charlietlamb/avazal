import { PanelFramePlane } from "@avazal/ui/components/panel-frame/panel-frame-plane";
import { PanelFrameRoot } from "@avazal/ui/components/panel-frame/panel-frame-root";
import { PanelFrameSidebar } from "@avazal/ui/components/panel-frame/panel-frame-sidebar";

export const PanelFrame = Object.assign(PanelFrameRoot, {
  Plane: PanelFramePlane,
  Sidebar: PanelFrameSidebar,
});
