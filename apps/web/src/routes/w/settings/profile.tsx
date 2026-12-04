import { createFileRoute } from "@tanstack/react-router";
import { ProfileSection } from "@/components/settings/profile/profile-section";

export const Route = createFileRoute("/w/settings/profile")({
  codeSplitGroupings: [],
  component: ProfileSection,
});
