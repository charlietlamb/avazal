import { SITE_ORIGIN } from "@avazal/schema/public/endpoints";
import { createFileRoute } from "@tanstack/react-router";
import { DesktopDownload } from "@/components/desktop/desktop-download";
import { DISPLAY_FONT_PRELOAD } from "@/lib/fonts";

import { DOWNLOAD_DESCRIPTION } from "@/lib/site/public-site";

export const Route = createFileRoute("/download")({
  head: () => ({
    meta: [
      { title: "Download Avazal for Mac" },
      { name: "description", content: DOWNLOAD_DESCRIPTION },
    ],
    links: [
      DISPLAY_FONT_PRELOAD,
      { rel: "canonical", href: `${SITE_ORIGIN}/download` },
      { rel: "alternate", type: "text/markdown", href: "/download.md" },
    ],
  }),
  component: DesktopDownload,
});
