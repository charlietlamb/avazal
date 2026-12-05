import { Suspense } from "react";
import { Panel } from "@/ledger/components/panel/panel";
import { LogList } from "@/ledger/features/log/log-list";
import { LogLiveIndicator } from "@/ledger/features/log/log-live-indicator";
import { LogToolbar } from "@/ledger/features/log/log-toolbar";

export function LogPage() {
  return (
    <Panel>
      <Panel.Header>
        <Panel.Title>Log</Panel.Title>
        <LogLiveIndicator />
      </Panel.Header>
      <LogToolbar />
      <Suspense>
        <LogList />
      </Suspense>
    </Panel>
  );
}
