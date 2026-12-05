import { Suspense } from "react";
import { Panel } from "@/ledger/components/panel/panel";
import { LogEventPane } from "@/ledger/features/log/log-event-pane";
import { LogList } from "@/ledger/features/log/log-list";
import { LogLiveIndicator } from "@/ledger/features/log/log-live-indicator";
import { LogToolbar } from "@/ledger/features/log/log-toolbar";
import { useLogSearch } from "@/ledger/features/log/use-log-search";

export function LogPage() {
  const { search } = useLogSearch();
  return (
    <Panel className="relative flex-row">
      <div className="flex min-w-0 grow basis-0 flex-col">
        <Panel.Header>
          <Panel.Title>Log</Panel.Title>
          <LogLiveIndicator />
        </Panel.Header>
        <LogToolbar />
        <Suspense>
          <LogList />
        </Suspense>
      </div>
      {search.open ? (
        <Suspense>
          <LogEventPane eventId={search.open} />
        </Suspense>
      ) : null}
    </Panel>
  );
}
