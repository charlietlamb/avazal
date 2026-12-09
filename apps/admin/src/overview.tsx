import { type StaffMetrics, WINDOW_DAYS } from "@avazal/schema/staff/metrics";
import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { dashboardPath } from "./dashboard-path";
import { MetricList } from "./metric-list";
import { OrganizationTable } from "./organization-table";
import { WindowLabel } from "./window-label";

export function Overview({
  metrics,
  page,
}: {
  readonly metrics: StaffMetrics;
  readonly page: string | null;
}) {
  return (
    <>
      <section aria-labelledby="overview">
        <h1 className="mb-5 font-semibold text-heading" id="overview">
          Usage overview
        </h1>
        <MetricList
          metrics={[
            ["Organizations", metrics.overview.workspaces],
            ["Distinct organization members", metrics.overview.users],
            [
              `Shared work milestones · ${WINDOW_DAYS} days`,
              metrics.overview.milestones,
            ],
          ]}
        />
      </section>
      <section aria-labelledby="organizations" className="mt-10">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-semibold text-title" id="organizations">
            Organizations
          </h2>
          <WindowLabel window={metrics.window} />
        </div>
        <OrganizationTable page={page} workspaces={metrics.workspaces} />
        {page !== null || metrics.next ? (
          <nav
            aria-label="Organization pages"
            className="mt-4 flex justify-end gap-2"
          >
            {page !== null && (
              <a className={buttonVariants({ variant: "line" })} href="/">
                First page
              </a>
            )}
            {metrics.next && (
              <a
                className={buttonVariants({ variant: "line" })}
                href={dashboardPath(metrics.next)}
              >
                Next page
              </a>
            )}
          </nav>
        ) : null}
      </section>
    </>
  );
}
