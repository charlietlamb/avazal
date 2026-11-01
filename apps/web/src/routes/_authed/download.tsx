import { createFileRoute } from "@tanstack/react-router";
import { DesktopDownload } from "@/components/desktop/desktop-download";

export const Route = createFileRoute("/_authed/download")({
  head: () => ({ meta: [{ title: "Download Avazal for Mac" }] }),
  ssr: false,
  component: DesktopDownload,
});
