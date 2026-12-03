import { createFileRoute } from "@tanstack/react-router";
import { DesktopDownload } from "@/components/desktop/desktop-download";
import { DISPLAY_FONT_PRELOAD } from "@/lib/fonts";

export const Route = createFileRoute("/download")({
  head: () => ({
    meta: [{ title: "Download Avazal for Mac" }],
    links: [
      DISPLAY_FONT_PRELOAD,
      { rel: "alternate", type: "text/markdown", href: "/download.md" },
    ],
  }),
  component: DesktopDownload,
});
