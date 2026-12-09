import { createFileRoute } from "@tanstack/react-router";
import { StaffOverviewPage } from "@/staff/pages/staff-overview-page";

export const Route = createFileRoute("/_dashboard/staff/")({
  component: StaffOverviewPage,
});
