import { AGENT_TURN_ROUTE, agentHost } from "@avazal/ledger/agent/agent-host";

const handed: Record<string, unknown>[] = [];

export const WRITTEN = "written by the agent";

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
    if (url.pathname.startsWith(AGENT_TURN_ROUTE)) {
      const { message } = await request.json();
      return Response.json({
        text: `${WRITTEN} <LINK1|${String(message).length}>`,
        inputTokens: 1,
        outputTokens: 1,
      });
    }
    handed.push(await request.json());
    return new Response(null, { status: 200 });
  },
};
