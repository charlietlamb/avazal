import { Suspense } from "react";
import { Panel } from "@/ledger/components/panel/panel";
import { EventPaneLayout } from "@/ledger/features/event/event-pane-layout";
import { LogEventNav } from "@/ledger/features/log/log-event-nav";
import { LogList } from "@/ledger/features/log/log-list";
import { LogLiveIndicator } from "@/ledger/features/log/log-live-indicator";
import { LogRowsSkeleton } from "@/ledger/features/log/log-rows-skeleton";
import { LogToolbar } from "@/ledger/features/log/log-toolbar";
import {
  useLogRequest,
  useLogSearch,
} from "@/ledger/features/log/use-log-search";
import { useLogSearchBox } from "@/ledger/features/log/use-log-search-box";

export function LogPage() {
  const { search } = useLogSearch();
  const { value, onChange, clearFilters } = useLogSearchBox();
  const filters = JSON.stringify(useLogRequest());
  return (
    <Panel>
      <EventPaneLayout eventId={search.open} nav={LogEventNav}>
        <Panel.Header>
          <Panel.Title>Log</Panel.Title>
          <LogLiveIndicator />
        </Panel.Header>
        <LogToolbar onQueryChange={onChange} query={value} />
        <Suspense
          fallback={
            <div className="min-h-0 grow basis-0 overflow-hidden px-6 pt-1">
              <LogRowsSkeleton count={24} label="Loading events" />
            </div>
          }
        >
          <LogList key={filters} onClearFilters={clearFilters} />
        </Suspense>
      </EventPaneLayout>
    </Panel>
  );
}
