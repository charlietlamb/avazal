import { PublicOriginsConfig } from "@avazal/schema/public/origins";
import { Config, Effect } from "effect";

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

const WORKSPACE_VIEWABLE = /^\/[^/]+\/v\/[^/]+\/?$/;

const REDIRECT_METHODS = new Set(["GET", "HEAD"]);

const WorkRedirectConfig = Config.all({
  enabled: Config.boolean("WORK_REDIRECT").pipe(Config.withDefault(false)),
  origins: PublicOriginsConfig,
});

export interface WorkRedirectSettings {
  enabled: boolean;
  site: string;
  work: string;
}

const underRoot = (path: string, root: string) =>
  path === root || path.startsWith(`${root}/`);

export const isWorkspacePath = (path: string) =>
  !RESERVED_ROOTS.some((root) => underRoot(path, root)) &&
  (APP_ROOTS.some((root) => underRoot(path, root)) ||
    WORKSPACE_VIEWABLE.test(path));

export const workRedirectUrl = (
  request: Request,
  { enabled, site, work }: WorkRedirectSettings
) => {
  const url = new URL(request.url);
  if (
    !enabled ||
    site === work ||
    url.origin !== site ||
    !REDIRECT_METHODS.has(request.method) ||
    !isWorkspacePath(url.pathname)
  ) {
    return null;
  }
  return new URL(`${url.pathname}${url.search}`, work);
};

const loadSettings = Effect.option(
  Effect.map(WorkRedirectConfig, ({ enabled, origins }) => ({
    enabled,
    site: origins.site,
    work: origins.work,
  }))
);

export const workRedirectResponse = (request: Request) => {
  const settings = Effect.runSync(loadSettings);
  if (settings._tag === "None") {
    return null;
  }
  const target = workRedirectUrl(request, settings.value);
  return target ? Response.redirect(target, 308) : null;
};
