import { createFileRoute } from "@tanstack/react-router";
import { Landing } from "@/components/landing/landing";
import { DISPLAY_FONT_PRELOAD } from "@/lib/fonts";

export const Route = createFileRoute("/home")({
  head: () => ({ links: [DISPLAY_FONT_PRELOAD] }),
  component: Landing,
});
