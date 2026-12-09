import { Suspense } from "react";
import { Panel } from "@/ledger/components/panel/panel";
import { EventPaneLayout } from "@/ledger/features/event/event-pane-layout";
import { LogEventNav } from "@/ledger/features/log/log-event-nav";
import { LogList } from "@/ledger/features/log/log-list";
import { LogListSkeleton } from "@/ledger/features/log/log-list-skeleton";
import { LogLiveIndicator } from "@/ledger/features/log/log-live-indicator";
import { LogRunsContext } from "@/ledger/features/log/log-runs-context";
import { LogToolbar } from "@/ledger/features/log/log-toolbar";
import {
  useLogRequest,
  useLogSearch,
} from "@/ledger/features/log/use-log-search";
import { useLogSearchBox } from "@/ledger/features/log/use-log-search-box";
import { useOpenRuns } from "@/ledger/features/timeline/use-open-runs";

export function LogPage() {
  const { search } = useLogSearch();
  const { value, onChange, clearFilters } = useLogSearchBox();
  const filters = JSON.stringify(useLogRequest());
  const runs = useOpenRuns();
  return (
    <Panel>
      <LogRunsContext value={runs}>
        <EventPaneLayout eventId={search.open} nav={LogEventNav}>
          <Panel.Header>
            <Panel.Actions>
              <LogLiveIndicator />
            </Panel.Actions>
          </Panel.Header>
          <LogToolbar onQueryChange={onChange} query={value} />
          <Suspense fallback={<LogListSkeleton />}>
            <LogList key={filters} onClearFilters={clearFilters} />
          </Suspense>
        </EventPaneLayout>
      </LogRunsContext>
    </Panel>
  );
}
