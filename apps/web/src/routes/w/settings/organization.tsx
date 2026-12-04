import { createFileRoute } from "@tanstack/react-router";
import { OrganizationSection } from "@/components/settings/organization/organization-section";

export const Route = createFileRoute("/w/settings/organization")({
  component: OrganizationSection,
});
