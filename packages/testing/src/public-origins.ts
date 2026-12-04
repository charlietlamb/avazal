import { DOCS_URL } from "@avazal/schema/public/docs";
import type { PublicOrigins } from "@avazal/schema/public/origins";

export const loopbackOrigins = (api: string): PublicOrigins => ({
  api,
  apiAliases: [],
  site: api,
  docs: DOCS_URL,
  work: api,
});
