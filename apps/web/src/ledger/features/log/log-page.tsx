import { SidePane } from "@avazal/ui/components/side-pane/side-pane";
import { CatchBoundary } from "@tanstack/react-router";
import { Suspense } from "react";
import { Panel } from "@/ledger/components/panel/panel";
import { LogEventPane } from "@/ledger/features/log/log-event-pane";
import { LogEventUnavailable } from "@/ledger/features/log/log-event-unavailable";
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
      <SidePane.Layout
        defaultSize={440}
        id="avazal:log-event-pane"
        pane={
          search.open ? (
            <CatchBoundary
              errorComponent={LogEventUnavailable}
              getResetKey={() => search.open ?? ""}
            >
              <Suspense>
                <LogEventPane eventId={search.open} />
              </Suspense>
            </CatchBoundary>
          ) : null
        }
      >
        <div className="flex min-w-0 grow basis-0 flex-col">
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
        </div>
      </SidePane.Layout>
    </Panel>
  );
}
