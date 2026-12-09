import { AGENT_TURN_ROUTE, agentHost } from "@avazal/ledger/agent/agent-host";
import { defineChannel, POST } from "eve/channels";
import { askerAuth, heldBy, postedIn, turnBodyOf } from "../lib/trigger-turn";

export default defineChannel({
  routes: [
    POST(`${AGENT_TURN_ROUTE}/:address`, async (request, { from, params }) => {
      const body = turnBodyOf(await request.json().catch(() => null));
      if (!(agentHost().verify(request) && params.address && body)) {
        return new Response(null, { status: 403 });
      }
      const { signal } = request;
      const source = from(params.address);
      const delivery = await source.send(body.message, {
        auth: body.asker === undefined ? null : askerAuth(body.asker),
      });
      try {
        const usage = { inputTokens: 0, outputTokens: 0 };
        let held: string | undefined;
        let postIn: string[] | undefined;
        for await (const event of delivery.stream({ signal })) {
          if (event.type === "usage.recorded") {
            usage.inputTokens += event.data.usage.inputTokens;
            usage.outputTokens += event.data.usage.outputTokens;
          }
          held ??= heldBy(event);
          postIn ??= postedIn(event);
        }
        const { reply, status } = await delivery.result({ signal });
        if (status === "failed") {
          return new Response(null, { status: 502 });
        }
        if (held !== undefined) {
          return Response.json({ text: "", held, ...usage });
        }
        if (postIn !== undefined) {
          return Response.json({ text: "", postIn, ...usage });
        }
        return reply
          ? Response.json({ text: reply, ...usage })
          : new Response(null, { status: 502 });
      } finally {
        await source.end({ reason: "trigger turn done" }).catch(() => null);
      }
    }),
  ],
});
