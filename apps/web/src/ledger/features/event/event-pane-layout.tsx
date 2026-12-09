import { SidePane } from "@avazal/ui/components/side-pane/side-pane";
import { CatchBoundary } from "@tanstack/react-router";
import { Fragment, type ReactNode, Suspense } from "react";
import { EventPaneSkeleton } from "@/ledger/features/event/event-pane-skeleton";
import { LogEventPane } from "@/ledger/features/log/log-event-pane";
import { LogEventUnavailable } from "@/ledger/features/log/log-event-unavailable";

export function EventPaneLayout({
  children,
  eventId,
  nav: Nav = Fragment,
}: {
  readonly children: ReactNode;
  readonly eventId: string | undefined;
  readonly nav?: (props: { readonly children: ReactNode }) => ReactNode;
}) {
  return (
    <SidePane.Layout
      defaultSize={440}
      id="avazal:log-event-pane"
      pane={
        eventId ? (
          <Suspense fallback={<EventPaneSkeleton />}>
            <Nav>
              <CatchBoundary
                errorComponent={LogEventUnavailable}
                getResetKey={() => eventId}
              >
                <Suspense fallback={<EventPaneSkeleton />}>
                  <LogEventPane eventId={eventId} />
                </Suspense>
              </CatchBoundary>
            </Nav>
          </Suspense>
        ) : null
      }
    >
      <div className="flex min-w-0 grow basis-0 flex-col">{children}</div>
    </SidePane.Layout>
  );
}
