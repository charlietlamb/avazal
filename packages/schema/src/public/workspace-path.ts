export const WORKSPACE_ROOT = "/w";

export const WORKSPACE_PATHS = {
  home: WORKSPACE_ROOT,
  acceptInvite: `${WORKSPACE_ROOT}/accept-invite`,
  agents: `${WORKSPACE_ROOT}/agents`,
  calendar: `${WORKSPACE_ROOT}/calendar`,
  chat: `${WORKSPACE_ROOT}/chat`,
  files: `${WORKSPACE_ROOT}/files`,
  inbox: `${WORKSPACE_ROOT}/inbox`,
  welcome: `${WORKSPACE_ROOT}/welcome`,
  settings: `${WORKSPACE_ROOT}/settings`,
  agentSettings: `${WORKSPACE_ROOT}/settings/agents`,
  codingAgents: `${WORKSPACE_ROOT}/settings/coding-agents`,
  keyboard: `${WORKSPACE_ROOT}/settings/keyboard`,
  mailboxes: `${WORKSPACE_ROOT}/settings/mailboxes`,
  notifications: `${WORKSPACE_ROOT}/settings/notifications`,
  organization: `${WORKSPACE_ROOT}/settings/organization`,
  profile: `${WORKSPACE_ROOT}/settings/profile`,
  slackSettings: `${WORKSPACE_ROOT}/settings/slack`,
  triggers: `${WORKSPACE_ROOT}/settings/triggers`,
} as const;

const APP_ROOTS = [
  ...new Set(
    Object.values(WORKSPACE_PATHS).flatMap((path) => {
      const [, , root] = path.split("/");
      return root === undefined ? [] : [`/${root}`];
    })
  ),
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
  "/settings",
  "/settings/api-keys",
  "/settings/data",
  "/settings/general",
  "/settings/members",
  "/settings/people",
  "/settings/profile",
]);

const HOME_PARAMS = ["compose", "folder", "mailbox", "send", "tab", "thread"];

const VIEWABLE = /^\/[^/]+\/v\/[^/]+\/?$/;

const W_SLUG_VIEWABLE = /^\/w\/v\/[^/]+\/?$/;

const ASSET = /\.[a-z0-9]+$/i;

const TRAILING_SLASHES = /\/+$/;

export const SIGN_IN_ERROR_PARAM = "error";

const underRoot = (path: string, root: string) =>
  path === root || path.startsWith(`${root}/`);

export const carriesSignInError = (search: string) =>
  new URLSearchParams(search).has(SIGN_IN_ERROR_PARAM);

export const workspacePath = (path: string) =>
  path === "/" ? WORKSPACE_ROOT : `${WORKSPACE_ROOT}${path}`;

export const inWorkspace = (pathname: string) =>
  underRoot(pathname, WORKSPACE_ROOT)
    ? pathname.slice(WORKSPACE_ROOT.length) || "/"
    : pathname;

const isLegacyPath = (pathname: string, search: URLSearchParams) => {
  if (pathname === "/") {
    return (
      !search.has(SIGN_IN_ERROR_PARAM) &&
      HOME_PARAMS.some((key) => search.has(key))
    );
  }
  if (DASHBOARD_PATHS.has(pathname.replace(TRAILING_SLASHES, ""))) {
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

export const desktopWorkspaceHref = (href: string) => {
  const { pathname, search, hash } = new URL(href, "http://desktop.invalid");
  if (pathname === "/" && !carriesSignInError(search)) {
    return `${WORKSPACE_ROOT}${search}${hash}`;
  }
  const moved = legacyWorkspaceHref(pathname, search);
  return moved === null ? href : `${moved}${hash}`;
};
