export const WORKSPACE_ROOT = "/w";

const APP_ROOTS = [
  "/accept-invite",
  "/agents",
  "/calendar",
  "/chat",
  "/files",
  "/inbox",
  "/settings",
  "/welcome",
];

const RESERVED_ROOTS = [
  WORKSPACE_ROOT,
  "/.well-known",
  "/api",
  "/desktop",
  "/dev",
  "/mcp",
  "/o",
  "/oauth",
  "/share",
  "/v1",
];

const DASHBOARD_PATHS = new Set([
  "/settings/data",
  "/settings/general",
  "/settings/people",
]);

const HOME_PARAMS = ["compose", "folder", "mailbox", "send", "tab", "thread"];

const VIEWABLE = /^\/[^/]+\/v\/[^/]+\/?$/;

const W_SLUG_VIEWABLE = /^\/w\/v\/[^/]+\/?$/;

const ASSET = /\.[a-z0-9]+$/i;

const underRoot = (path: string, root: string) =>
  path === root || path.startsWith(`${root}/`);

export const workspacePath = (path: string) =>
  path === "/" ? WORKSPACE_ROOT : `${WORKSPACE_ROOT}${path}`;

export const inWorkspace = (pathname: string) =>
  underRoot(pathname, WORKSPACE_ROOT)
    ? pathname.slice(WORKSPACE_ROOT.length) || "/"
    : pathname;

const isLegacyPath = (pathname: string, search: URLSearchParams) => {
  if (pathname === "/") {
    return HOME_PARAMS.some((key) => search.has(key));
  }
  if (DASHBOARD_PATHS.has(pathname)) {
    return false;
  }
  return (
    W_SLUG_VIEWABLE.test(pathname) ||
    (!RESERVED_ROOTS.some((root) => underRoot(pathname, root)) &&
      ((APP_ROOTS.some((root) => underRoot(pathname, root)) &&
        !ASSET.test(pathname)) ||
        VIEWABLE.test(pathname)))
  );
};

export const legacyWorkspaceHref = (pathname: string, search = "") =>
  isLegacyPath(pathname, new URLSearchParams(search))
    ? `${workspacePath(pathname)}${search}`
    : null;
