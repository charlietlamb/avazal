import { createFileRoute } from "@tanstack/react-router";
import { queryClient } from "@/query-client";
import { StaffPage } from "@/staff/staff-page";
import { staffUsageOptions } from "@/staff/staff-queries";

export const Route = createFileRoute("/_dashboard/staff")({
  loader: ({ context }) =>
    context.session === "signedIn" &&
    queryClient.ensureQueryData(staffUsageOptions()),
  component: StaffPage,
});
