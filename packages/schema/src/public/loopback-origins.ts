import { DOCS_URL } from "./docs";
import type { PublicOrigins } from "./origins";

export const loopbackOrigins = (api: string): PublicOrigins => ({
  api,
  apiAliases: [],
  site: api,
  docs: DOCS_URL,
  work: api,
});
