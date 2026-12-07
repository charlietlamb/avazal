import type { ReactNode } from "react";
import { Panel } from "@/ledger/components/panel/panel";
import { Settings } from "@/ledger/features/settings/layout/settings";

export function SessionsPanel({ children }: { readonly children: ReactNode }) {
  return (
    <Panel>
      <Panel.Header>
        <Panel.Title>Sessions</Panel.Title>
      </Panel.Header>
      <Settings>{children}</Settings>
    </Panel>
  );
}
