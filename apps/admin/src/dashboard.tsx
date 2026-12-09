import type { StaffMetrics } from "@avazal/schema/staff/metrics";
import { EmptyState } from "@avazal/ui/components/feedback/empty-state";
import { renderToStaticMarkup } from "react-dom/server";
import { Layout } from "./layout";
import { OrganizationDetail } from "./organization-detail";
import { Overview } from "./overview";

export const dashboard = (
  metrics: StaffMetrics | undefined,
  page: string | null,
  id: string | null,
  nonce: string
) => {
  const org = metrics?.workspaces.find((workspace) => workspace.id === id);
  let status = 200;
  let title = "Usage overview";
  if (!metrics) {
    status = 503;
    title = "Dashboard unavailable";
  } else if (id !== null && !org) {
    status = 404;
    title = "Organization not found";
  } else if (org) {
    title = "Organization usage";
  }

  const content = (() => {
    if (!metrics || status === 404) {
      return (
        <EmptyState variant="table">
          <EmptyState.Title>{title}</EmptyState.Title>
        </EmptyState>
      );
    }
    if (org) {
      return (
        <OrganizationDetail org={org} page={page} window={metrics.window} />
      );
    }
    return <Overview metrics={metrics} page={page} />;
  })();

  return {
    status,
    html: `<!doctype html>${renderToStaticMarkup(
      <Layout nonce={nonce} title={title}>
        {content}
      </Layout>
    )}`,
  };
};
