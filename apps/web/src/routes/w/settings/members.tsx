import { createFileRoute } from "@tanstack/react-router";
import { MembersSection } from "@/components/settings/members/members-section";

export const Route = createFileRoute("/w/settings/members")({
  component: MembersSection,
});
