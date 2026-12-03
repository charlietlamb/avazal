import { PRIVACY_EMAIL } from "@/components/legal/legal-meta";
import { DOCS_ORIGIN, PRODUCT_DESCRIPTION, SITE_ORIGIN } from "./public-site";

const homepage = `${SITE_ORIGIN}/`;
const organization = `${homepage}#organization`;

export const homeEntities = [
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
];
