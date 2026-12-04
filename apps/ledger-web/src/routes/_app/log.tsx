import { createFileRoute } from "@tanstack/react-router";
import { Suspense } from "react";
import { Panel } from "@/components/panel/panel";
import { LogList } from "@/features/log/log-list";
import { LogLiveIndicator } from "@/features/log/log-live-indicator";
import { logSearchSchema, toEventsInput } from "@/features/log/log-search";
import { LogToolbar } from "@/features/log/log-toolbar";
import { eventsSearchOptions } from "@/queries/event-queries";
import { peopleOptions } from "@/queries/people-queries";
import { sourcesOptions } from "@/queries/source-queries";

export const Route = createFileRoute("/_app/log")({
  validateSearch: logSearchSchema,
  loaderDeps: ({ search }) => ({ search }),
  loader: ({ context, deps }) =>
    Promise.all([
      context.queryClient.ensureInfiniteQueryData(
        eventsSearchOptions(toEventsInput(deps.search))
      ),
      context.queryClient.ensureQueryData(sourcesOptions()),
      context.queryClient.ensureQueryData(peopleOptions()),
    ]),
  component: LogPage,
});

function LogPage() {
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
