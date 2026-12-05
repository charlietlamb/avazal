import { currentSession } from "@/lib/auth/get-session";
import { state } from "@/lib/auth/session-state";
import { demoSite } from "@/lib/site/demo-site";

export const dashboardSession = () =>
  demoSite ? state("signedIn") : currentSession();
