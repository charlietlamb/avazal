import { createFileRoute } from "@tanstack/react-router";
import { LandingFrame } from "@/components/landing/landing-frame";
import { FADE_LINK } from "@/lib/links/link-classes";
import {
  DOCS_ORIGIN,
  MCP_GUIDE_URL,
  OPENAPI_URL,
  SITE_ORIGIN,
} from "@/lib/site/public-site";

const title = "Avazal API, MCP and CLI";
const description =
  "Build a workspace integration with the Avazal API, connect an agent through MCP, or call operations from the macOS command line.";

export const Route = createFileRoute("/developers")({
  head: () => ({
    meta: [
      { title: `${title} documentation` },
      { name: "description", content: description },
    ],
    links: [{ rel: "canonical", href: `${SITE_ORIGIN}/developers` }],
  }),
  component: Developers,
});

const resources = [
  {
    title: "Avazal API reference",
    href: `${DOCS_ORIGIN}/api-reference/overview`,
    description:
      "Call workspace operations over HTTP with a scoped API key. Browse the reference for inputs, outputs and permissions.",
  },
  {
    title: "Avazal MCP server",
    href: MCP_GUIDE_URL,
    description:
      "Connect an MCP client to Avazal and authorize it to work with workspace data. The connection guide covers OAuth, API keys and local connections.",
  },
  {
    title: "Avazal CLI",
    href: `${DOCS_ORIGIN}/cli`,
    description:
      "Use the command-line tool that ships with Avazal for Mac to discover operations and call them from your terminal.",
  },
];

function Developers() {
  return (
    <LandingFrame body={description} title={title}>
      <ul className="flex max-w-140 flex-col gap-5 text-body text-muted-foreground">
        {resources.map((resource) => (
          <li className="flex flex-col gap-1" key={resource.href}>
            <a className={FADE_LINK} href={resource.href}>
              {resource.title}
            </a>
            <p>{resource.description}</p>
          </li>
        ))}
      </ul>
      <a className={FADE_LINK} href={OPENAPI_URL}>
        OpenAPI specification
      </a>
    </LandingFrame>
  );
}
