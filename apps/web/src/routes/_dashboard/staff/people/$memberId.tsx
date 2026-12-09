import { createFileRoute } from "@tanstack/react-router";
import { StaffPersonPage } from "@/staff/pages/staff-person-page";

export const Route = createFileRoute("/_dashboard/staff/people/$memberId")({
  component: StaffPersonPage,
});
