import { createFileRoute } from "@tanstack/react-router";
import { KeyboardSection } from "@/components/settings/keyboard/keyboard-section";

export const Route = createFileRoute("/_authed/settings/keyboard")({
  component: KeyboardSection,
});
