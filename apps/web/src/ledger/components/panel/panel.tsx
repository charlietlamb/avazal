import { PanelAside } from "@/ledger/components/panel/panel-aside";
import { PanelHeader } from "@/ledger/components/panel/panel-header";
import { PanelMain } from "@/ledger/components/panel/panel-main";
import { PanelRoot } from "@/ledger/components/panel/panel-root";
import { PanelSplit } from "@/ledger/components/panel/panel-split";
import { PanelTitle } from "@/ledger/components/panel/panel-title";

export const Panel = Object.assign(PanelRoot, {
  Header: PanelHeader,
  Title: PanelTitle,
  Split: PanelSplit,
  Main: PanelMain,
  Aside: PanelAside,
});
