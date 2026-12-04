import { DOCS_URL } from "@avazal/schema/public/docs";
import { SITE_ORIGIN } from "@avazal/schema/public/endpoints";
import { createFileRoute, Link } from "@tanstack/react-router";
import { LandingFrame } from "@/components/landing/landing-frame";
import { FADE_LINK } from "@/lib/links/link-classes";
import { PRODUCT_DESCRIPTION } from "@/lib/site/public-site";

export const Route = createFileRoute("/about")({
  head: () => ({
    meta: [
      { title: "About Avazal" },
      { name: "description", content: PRODUCT_DESCRIPTION },
    ],
    links: [
      { rel: "canonical", href: `${SITE_ORIGIN}/about` },
      { rel: "alternate", type: "text/markdown", href: "/about.md" },
    ],
  }),
  component: About,
});

function About() {
  return (
    <LandingFrame body={PRODUCT_DESCRIPTION} title="About Avazal">
      <div className="flex max-w-140 flex-col gap-4 text-body text-muted-foreground">
        <p>
          Engineering teams make decisions across Slack, email, issues and
          documents. Avazal brings that context together so you can find a
          decision, turn a conversation into a task and follow the work without
          looking through each tool separately.
        </p>
        <p>
          Workspace members choose which accounts to connect and what their API
          and MCP clients can access. Read the{" "}
          <a className={FADE_LINK} href={`${DOCS_URL}/security`}>
            security overview
          </a>{" "}
          to learn how Avazal handles workspace data and credentials.
        </p>
        <Link className={FADE_LINK} to="/contact">
          Contact Avazal
        </Link>
      </div>
    </LandingFrame>
  );
}
