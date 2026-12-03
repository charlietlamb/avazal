import { createFileRoute } from "@tanstack/react-router";
import { PrivacyPolicy } from "@/components/legal/privacy-policy";
import { DISPLAY_FONT_PRELOAD } from "@/lib/fonts";

import { SITE_ORIGIN } from "@/lib/site/public-site";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: "Privacy Policy · Avazal" },
      {
        name: "description",
        content:
          "How Avazal collects, uses and protects your data, including Gmail data.",
      },
    ],
    links: [
      DISPLAY_FONT_PRELOAD,
      { rel: "canonical", href: `${SITE_ORIGIN}/privacy` },
      { rel: "alternate", type: "text/markdown", href: "/privacy.md" },
    ],
  }),
  component: PrivacyPolicy,
});
