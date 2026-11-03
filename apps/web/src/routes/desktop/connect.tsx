import { createFileRoute } from "@tanstack/react-router";
import { DesktopConnect } from "@/components/desktop/desktop-connect";

export const Route = createFileRoute("/desktop/connect")({
  head: () => ({ meta: [{ title: "Connecting Google · Avazal for Mac" }] }),
  component: DesktopConnect,
});
