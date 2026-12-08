import type { TriggersHeaderProps } from "@/components/triggers/triggers-header";
import { Panel } from "@/ledger/components/panel/panel";

export function LedgerTriggersHeader({
  actions,
  name,
  ruled,
  status,
}: TriggersHeaderProps) {
  return (
    <Panel.Header className={ruled ? undefined : "shadow-none"} title={name}>
      {status}
      {actions === undefined ? null : <Panel.Actions>{actions}</Panel.Actions>}
    </Panel.Header>
  );
}
