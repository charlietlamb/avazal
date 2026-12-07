import { SITE_ORIGIN } from "@avazal/schema/public/endpoints";
import { createFileRoute } from "@tanstack/react-router";
import { PrivacyPolicy } from "@/components/legal/privacy-policy";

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
      { rel: "canonical", href: `${SITE_ORIGIN}/privacy` },
      { rel: "alternate", type: "text/markdown", href: "/privacy.md" },
    ],
  }),
  component: PrivacyPolicy,
});
