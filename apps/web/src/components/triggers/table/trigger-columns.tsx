import type { TriggerWhen } from "@avazal/schema/ambient/triggers/trigger";
import type { DataColumn } from "@avazal/ui/components/tables/data-table";
import type { FilterField } from "@avazal/ui/lib/table-toolbar/filter-field";
import {
  FunnelSimpleIcon,
  TerminalWindowIcon,
  TextAlignLeftIcon,
} from "@phosphor-icons/react";
import type { ReactNode } from "react";
import { AgentPill } from "@/components/triggers/pills/agent-pill";
import { TriggerSentence } from "@/components/triggers/pills/trigger-sentence";
import { ColumnHead } from "@/components/triggers/table/column-head";
import type { ShownAgent } from "@/triggers/shown-agent";

export const LANE = "flex h-full min-w-0 flex-1 items-center px-3";

export const DIM = "in-data-off:opacity-45";

export const nameColumn = <Row,>(
  cell: (row: Row) => ReactNode
): DataColumn<Row> => ({
  id: "trigger",
  header: (
    <ColumnHead
      className="pr-3 pl-9.5"
      icon={TextAlignLeftIcon}
      label="Trigger"
    />
  ),
  cell,
});

export const whenColumn = <Row,>(
  fields: ReadonlyMap<string, FilterField>,
  whenOf: (row: Row) => TriggerWhen
): DataColumn<Row> => ({
  id: "when",
  width: 340,
  header: <ColumnHead icon={FunnelSimpleIcon} label="When" />,
  cell: (row) => (
    <span className={`${LANE} ${DIM}`}>
      <TriggerSentence fields={fields} when={whenOf(row)} />
    </span>
  ),
});

export const agentColumn = <Row,>(
  agentOf: (row: Row) => ShownAgent
): DataColumn<Row> => ({
  id: "agent",
  width: 150,
  header: <ColumnHead icon={TerminalWindowIcon} label="Agent" />,
  cell: (row) => (
    <span className={`${LANE} ${DIM}`}>
      <AgentPill harness={agentOf(row)} />
    </span>
  ),
});
