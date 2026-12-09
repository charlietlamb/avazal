import { agentHost } from "@avazal/ledger/agent/agent-host";

const handed: Record<string, unknown>[] = [];

export const HANDED_ROUTE = "/fake/handed";
export const ZONE_ROUTE = "/fake/zone";

export default {
  fetch: async (request: Request) => {
    const url = new URL(request.url);
    if (url.pathname === HANDED_ROUTE) {
      return Response.json(handed);
    }
    if (url.pathname === ZONE_ROUTE) {
      const team = url.searchParams.get("team") ?? "";
      const user = url.searchParams.get("user") ?? "";
      return Response.json(await agentHost().timeZone(team, user));
    }
    handed.push(await request.json());
    return new Response(null, { status: 200 });
  },
};
