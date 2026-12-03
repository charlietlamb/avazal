import { PRIVACY_EMAIL } from "@/components/legal/legal-meta";
import {
  DOCS_ORIGIN,
  OPENAPI_URL,
  PRODUCT_DESCRIPTION,
  SITE_ORIGIN,
} from "./public-site";

const homepage = `${SITE_ORIGIN}/`;
const image = `${SITE_ORIGIN}/og.png`;
const organization = `${homepage}#organization`;

export const discoveryLinks = [
  { rel: "alternate", type: "text/markdown", href: "/index.md" },
  { rel: "sitemap", href: "/sitemap.xml" },
  { rel: "describedby", href: "/llms.txt" },
  { rel: "ard", href: "/.well-known/ard.json" },
  { rel: "api-catalog", href: "/.well-known/api-catalog" },
  { rel: "service-desc", href: OPENAPI_URL },
  { rel: "service-doc", href: DOCS_ORIGIN },
];

export const homeHead = () => ({
  meta: [
    { title: "Avazal · The agentic workspace for engineering teams" },
    { name: "description", content: PRODUCT_DESCRIPTION },
    { property: "og:title", content: "Avazal" },
    { property: "og:description", content: PRODUCT_DESCRIPTION },
    { property: "og:url", content: homepage },
    { property: "og:type", content: "website" },
    { property: "og:image", content: image },
    { name: "twitter:card", content: "summary_large_image" },
    {
      "script:ld+json": {
        "@context": "https://schema.org",
        "@graph": [
          {
            "@type": "Organization",
            "@id": organization,
            name: "Avazal",
            url: homepage,
            description: PRODUCT_DESCRIPTION,
            logo: `${SITE_ORIGIN}/favicon.svg`,
            contactPoint: {
              "@type": "ContactPoint",
              contactType: "support",
              email: PRIVACY_EMAIL,
            },
          },
          {
            "@type": "SoftwareApplication",
            operatingSystem: "Web, macOS",
            "@id": `${homepage}#app`,
            name: "Avazal",
            url: homepage,
            description: PRODUCT_DESCRIPTION,
            applicationCategory: "BusinessApplication",
            publisher: { "@id": organization },
            softwareHelp: DOCS_ORIGIN,
          },
        ],
      },
    },
  ],
  links: [{ rel: "canonical", href: homepage }, ...discoveryLinks],
});
