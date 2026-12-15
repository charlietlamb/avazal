import { DOCS_URL } from "@avazal/schema/public/docs";
import { SITE_ORIGIN } from "@avazal/schema/public/endpoints";
import { createFileRoute, Link } from "@tanstack/react-router";
import { LandingCopy } from "@/components/landing/landing-copy";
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
      <LandingCopy>
        <p>
          Teams decide things in Slack threads, ship them in pull requests and
          hand work to agents that start every session knowing nothing. Avazal
          follows that work as it happens, so anyone on the team, or any agent
          they connect, can see who is doing what, what was decided and what
          shipped.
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
      </LandingCopy>
    </LandingFrame>
  );
}
