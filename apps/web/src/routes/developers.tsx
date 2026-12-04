import { SITE_ORIGIN } from "@avazal/schema/public/endpoints";
import { createFileRoute } from "@tanstack/react-router";
import { LandingFrame } from "@/components/landing/landing-frame";
import { FADE_LINK } from "@/lib/links/link-classes";
import {
  DEVELOPER_DESCRIPTION,
  DEVELOPER_TITLE,
  developerResources,
  openApiResource,
} from "@/lib/site/developer-resources";

export const Route = createFileRoute("/developers")({
  head: () => ({
    meta: [
      { title: `${DEVELOPER_TITLE} documentation` },
      { name: "description", content: DEVELOPER_DESCRIPTION },
    ],
    links: [
      { rel: "canonical", href: `${SITE_ORIGIN}/developers` },
      { rel: "alternate", type: "text/markdown", href: "/developers.md" },
    ],
  }),
  component: Developers,
});

function Developers() {
  return (
    <LandingFrame body={DEVELOPER_DESCRIPTION} title={DEVELOPER_TITLE}>
      <ul className="flex max-w-140 flex-col gap-5 text-body text-muted-foreground">
        {developerResources.map((resource) => (
          <li className="flex flex-col gap-1" key={resource.href}>
            <a className={FADE_LINK} href={resource.href}>
              {resource.title}
            </a>
            <p>{resource.description}</p>
          </li>
        ))}
      </ul>
      <a className={FADE_LINK} href={openApiResource.href}>
        {openApiResource.title}
      </a>
    </LandingFrame>
  );
}
