import { SITE_ORIGIN } from "@avazal/schema/public/endpoints";
import { redirect } from "@tanstack/react-router";
import { currentSession } from "@/lib/auth/get-session";
import { state } from "@/lib/auth/session-state";

export const demoSite = import.meta.env.VITE_DEMO_SITE === "true";

const DEMO_ROUTES: ReadonlySet<string> = new Set([
  "/",
  "/_dashboard",
  "/settings",
]);

export const leaveDemo = (href: string, routeIds: readonly string[]) => {
  if (demoSite && !routeIds.some((id) => DEMO_ROUTES.has(id))) {
    throw redirect({ href: `${SITE_ORIGIN}${href}` });
  }
};

export const dashboardSession = () =>
  demoSite ? state("signedIn") : currentSession();
