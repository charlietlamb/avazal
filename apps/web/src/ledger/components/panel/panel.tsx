import { PanelHeader } from "@/ledger/components/panel/panel-header";
import { PanelRoot } from "@/ledger/components/panel/panel-root";
import { PanelTitle } from "@/ledger/components/panel/panel-title";

export const Panel = Object.assign(PanelRoot, {
  Header: PanelHeader,
  Title: PanelTitle,
});
