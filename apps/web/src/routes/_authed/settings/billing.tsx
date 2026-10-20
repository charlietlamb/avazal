import { createFileRoute } from "@tanstack/react-router";
import { BillingSection } from "@/components/settings/billing/billing-section";

export const Route = createFileRoute("/_authed/settings/billing")({
  component: BillingSection,
});
