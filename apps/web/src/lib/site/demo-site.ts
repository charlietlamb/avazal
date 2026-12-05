import { SITE_ORIGIN } from "@avazal/schema/public/endpoints";
import { redirect } from "@tanstack/react-router";

export const demoSite = import.meta.env.VITE_DEMO_SITE === "true";

const DEMO_ROUTES: ReadonlySet<string> = new Set([
  "/",
  "/_dashboard",
  "/settings",
]);

export const siteHref = (href: string, routeIds: readonly string[]) =>
  routeIds.some((id) => DEMO_ROUTES.has(id)) ? null : `${SITE_ORIGIN}${href}`;

export const leaveDemo = (href: string, routeIds: readonly string[]) => {
  const target = demoSite ? siteHref(href, routeIds) : null;
  if (target !== null) {
    throw redirect({ href: target });
  }
};
