import { createFileRoute } from "@tanstack/react-router";
import { StaffOrganizationsPage } from "@/staff/pages/staff-organizations-page";
import { validateStaffSearch } from "@/staff/staff-search";

export const Route = createFileRoute("/_dashboard/staff/organizations/")({
  validateSearch: validateStaffSearch,
  component: StaffOrganizationsPage,
});
