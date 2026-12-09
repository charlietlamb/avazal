import { createFileRoute } from "@tanstack/react-router";
import { StaffOrganizationPage } from "@/staff/pages/staff-organization-page";

export const Route = createFileRoute(
  "/_dashboard/staff/organizations/$organizationId"
)({
  component: StaffOrganizationPage,
});
