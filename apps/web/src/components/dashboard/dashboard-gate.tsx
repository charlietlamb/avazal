import { DemoGate } from "@/components/dashboard/demo-gate";
import { SessionGate } from "@/components/dashboard/session-gate";
import { demoSite } from "@/lib/site/demo-site";

export const DashboardGate = demoSite ? DemoGate : SessionGate;
