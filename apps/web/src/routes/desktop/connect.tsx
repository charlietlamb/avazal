import { createFileRoute } from "@tanstack/react-router";
import { DesktopReturn } from "@/components/desktop/desktop-return";

export const Route = createFileRoute("/desktop/connect")({
  head: () => ({ meta: [{ title: "Opening Avazal" }] }),
  component: DesktopReturn,
});
