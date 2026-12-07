import { createFileRoute } from "@tanstack/react-router";
import { TermsOfService } from "@/components/legal/terms-of-service";

export const Route = createFileRoute("/terms")({
  head: () => ({
    meta: [
      { title: "Terms of Service · Avazal" },
      { name: "description", content: "The terms for using Avazal." },
    ],
    links: [{ rel: "alternate", type: "text/markdown", href: "/terms.md" }],
  }),
  component: TermsOfService,
});
