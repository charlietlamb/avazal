import { legacyWorkspaceHref } from "@avazal/schema/public/workspace-path";

const REDIRECT_METHODS = new Set(["GET", "HEAD"]);

export const legacyRedirectResponse = (request: Request) => {
  if (!REDIRECT_METHODS.has(request.method)) {
    return null;
  }
  const url = new URL(request.url);
  const moved = legacyWorkspaceHref(url.pathname, url.search);
  return moved === null ? null : Response.redirect(new URL(moved, url), 308);
};
