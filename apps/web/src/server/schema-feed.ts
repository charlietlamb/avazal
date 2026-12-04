import { SITE_ORIGIN } from "@avazal/schema/public/endpoints";
import { developerResources } from "../lib/site/developer-resources";
import { homeEntities } from "../lib/site/home-entities";

const FEED_PATH = "/schema-feed.jsonl";

const items = [
  ...homeEntities,
  ...developerResources.map(({ title, href, description }) => ({
    "@type": "TechArticle",
    "@id": href,
    url: href,
    name: title,
    description,
  })),
];

export const schemaFeedDocuments = [
  [
    "/schemamap.xml",
    {
      type: "application/xml; charset=utf-8",
      body: `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:sf="http://schema.org/schemas/schemafeed/0.1">
  <url>
    <loc>${SITE_ORIGIN}${FEED_PATH}</loc>
    <sf:contentType>structuredData/schema.org</sf:contentType>
  </url>
</urlset>
`,
    },
  ],
  [
    FEED_PATH,
    {
      type: "application/jsonl; charset=utf-8",
      body: items
        .map(
          (item) =>
            `${JSON.stringify({ "@context": "https://schema.org", ...item })}\n`
        )
        .join(""),
    },
  ],
] as const;
