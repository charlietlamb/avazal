import type { StaffMetrics, Workspace } from "@avazal/schema/staff/metrics";
import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { dashboardPath } from "./dashboard-path";
import { MetricList } from "./metric-list";
import { WindowLabel } from "./window-label";

export function OrganizationDetail({
  org,
  page,
  window,
}: {
  readonly org: Workspace;
  readonly page: string | null;
  readonly window: StaffMetrics["window"];
}) {
  return (
    <>
      <header className="flex flex-col items-start gap-3">
        <a
          className={buttonVariants({ variant: "line" })}
          href={dashboardPath(page)}
        >
          All organizations
        </a>
        <h1 className="font-semibold text-heading">Organization {org.id}</h1>
      </header>
      <section aria-labelledby="coverage" className="mt-10">
        <h2 className="mb-4 font-semibold text-title" id="coverage">
          Members and connections
        </h2>
        <MetricList
          metrics={[
            ["Members", org.members],
            ["Slack / GitHub providers", org.providers],
            ["Active installs", org.active],
            ["Recording channels", org.channels],
            ["Recording repositories", org.repositories],
          ]}
        />
      </section>
      <section aria-labelledby="activity" className="mt-10">
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-semibold text-title" id="activity">
            Usage
          </h2>
          <WindowLabel window={window} />
        </div>
        <MetricList
          metrics={[
            ["Captured messages", org.messages],
            ["External events (milestones)", org.externalEvents],
            ["Shared Inbox items created", org.inboxCreated],
            [
              "New shared Inbox items currently marked done",
              org.inboxMarkedDone,
            ],
            [
              "Successful trigger sends to recording channels",
              org.notifications,
            ],
          ]}
        />
      </section>
    </>
  );
}
