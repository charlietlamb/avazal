import { DOCS_URL } from "@avazal/schema/public/docs";
import { SITE_ORIGIN } from "@avazal/schema/public/endpoints";
import { HOME_DESCRIPTION, HOME_TITLE } from "./home-copy";
import { homeEntities } from "./home-entities";
import { OPENAPI_URL } from "./public-site";

const title = `Avazal · ${HOME_TITLE}`;
const homepage = `${SITE_ORIGIN}/`;
const image = `${SITE_ORIGIN}/icon.png`;

export const discoveryLinks = [
  { rel: "alternate", type: "text/markdown", href: "/index.md" },
  { rel: "sitemap", href: "/sitemap.xml" },
  { rel: "describedby", href: "/llms.txt" },
  { rel: "ard", href: "/.well-known/ard.json" },
  { rel: "api-catalog", href: "/.well-known/api-catalog" },
  { rel: "service-desc", href: OPENAPI_URL },
  { rel: "service-doc", href: DOCS_URL },
];

export const homeHead = () => ({
  meta: [
    { title },
    { name: "description", content: HOME_DESCRIPTION },
    { property: "og:title", content: title },
    { property: "og:description", content: HOME_DESCRIPTION },
    { property: "og:url", content: homepage },
    { property: "og:type", content: "website" },
    { property: "og:image", content: image },
    { name: "twitter:card", content: "summary" },
    {
      "script:ld+json": {
        "@context": "https://schema.org",
        "@graph": homeEntities,
      },
    },
  ],
  links: [{ rel: "canonical", href: homepage }, ...discoveryLinks],
});
