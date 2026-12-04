import { PanelHeader } from "@/components/panel/panel-header";
import { PanelRoot } from "@/components/panel/panel-root";
import { PanelTitle } from "@/components/panel/panel-title";

export const Panel = Object.assign(PanelRoot, {
  Header: PanelHeader,
  Title: PanelTitle,
});
