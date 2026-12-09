import { createFileRoute } from "@tanstack/react-router";
import { StaffPeoplePage } from "@/staff/pages/staff-people-page";
import { validateStaffSearch } from "@/staff/staff-search";

export const Route = createFileRoute("/_dashboard/staff/people/")({
  validateSearch: validateStaffSearch,
  component: StaffPeoplePage,
});
