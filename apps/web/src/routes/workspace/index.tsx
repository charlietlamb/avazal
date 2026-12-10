import { SITE_ORIGIN } from "@avazal/schema/public/endpoints";
import { createFileRoute } from "@tanstack/react-router";
import { WorkspaceLanding } from "@/components/landing/workspace-landing";

const title = "Avazal · Workspace";
const description = "Work with your team, tools, and agents in one workspace.";
const url = `${SITE_ORIGIN}/workspace`;

export const Route = createFileRoute("/workspace/")({
  component: WorkspaceLanding,
  head: () => ({
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:url", content: url },
    ],
    links: [{ rel: "canonical", href: url }],
  }),
});
