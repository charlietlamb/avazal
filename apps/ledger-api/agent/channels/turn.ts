import { AGENT_TURN_ROUTE, agentHost } from "@avazal/ledger/agent/agent-host";
import { defineChannel, POST } from "eve/channels";

const messageOf = async (request: Request) => {
  const body: unknown = await request.json().catch(() => null);
  return typeof body === "object" &&
    body !== null &&
    "message" in body &&
    typeof body.message === "string"
    ? body.message
    : undefined;
};

export default defineChannel({
  routes: [
    POST(`${AGENT_TURN_ROUTE}/:address`, async (request, { from, params }) => {
      const message = await messageOf(request);
      if (!(agentHost().verify(request) && params.address && message)) {
        return new Response(null, { status: 403 });
      }
      const { signal } = request;
      const source = from(params.address);
      const delivery = await source.send(message, { auth: null });
      try {
        const usage = { inputTokens: 0, outputTokens: 0 };
        for await (const event of delivery.stream({ signal })) {
          if (event.type === "usage.recorded") {
            usage.inputTokens += event.data.usage.inputTokens;
            usage.outputTokens += event.data.usage.outputTokens;
          }
        }
        const { reply, status } = await delivery.result({ signal });
        return status === "failed" || !reply
          ? new Response(null, { status: 502 })
          : Response.json({ text: reply, ...usage });
      } finally {
        await source.end({ reason: "trigger turn done" }).catch(() => null);
      }
    }),
  ],
});
