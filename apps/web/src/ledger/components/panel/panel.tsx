import { PanelActions } from "@/ledger/components/panel/panel-actions";
import { PanelAside } from "@/ledger/components/panel/panel-aside";
import { PanelCount } from "@/ledger/components/panel/panel-count";
import { PanelDetailActions } from "@/ledger/components/panel/panel-detail-actions";
import { PanelHeader } from "@/ledger/components/panel/panel-header";
import { PanelMain } from "@/ledger/components/panel/panel-main";
import { PanelRoot } from "@/ledger/components/panel/panel-root";
import { PanelSplit } from "@/ledger/components/panel/panel-split";

export const Panel = Object.assign(PanelRoot, {
  Actions: PanelActions,
  Aside: PanelAside,
  Count: PanelCount,
  DetailActions: PanelDetailActions,
  Header: PanelHeader,
  Main: PanelMain,
  Split: PanelSplit,
});
