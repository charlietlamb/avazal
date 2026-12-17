import { legacyWorkspaceHref } from "@avazal/schema/public/workspace-path";

import { demoSite } from "@/lib/site/demo-site";

const REDIRECT_METHODS = new Set(["GET", "HEAD"]);

export const legacyRedirectResponse = (request: Request) => {
  if (!REDIRECT_METHODS.has(request.method)) {
    return null;
  }
  const url = new URL(request.url);
  const moved = legacyWorkspaceHref(url.pathname, url.search, demoSite);
  return moved === null ? null : Response.redirect(new URL(moved, url), 308);
};
