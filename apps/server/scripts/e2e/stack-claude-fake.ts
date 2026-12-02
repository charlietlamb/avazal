interface FakeAgent {
  readonly id: string;
  readonly model: string;
  readonly name: string;
}

interface FakeSession {
  readonly id: string;
  readonly model: string;
}

const PREFIX = "/anthropic";
const SESSION = /^\/anthropic\/sessions\/([^/]+)(\/.*)?$/;

const agents: FakeAgent[] = [];
const sessions: FakeSession[] = [];
let rejecting = false;

const settled = (id: string) => ({
  data: [
    {
      id: `${id}_reply`,
      type: "agent.message",
      content: [{ type: "text", text: "Done in the fake Claude sandbox." }],
    },
    {
      id: `${id}_idle`,
      type: "session.status_idle",
      stop_reason: { type: "end_turn" },
    },
  ],
});

const sessionRoute = (method: string, id: string, rest: string) => {
  if (rest === "/events/stream") {
    return new Response("", {
      headers: { "content-type": "text/event-stream" },
    });
  }
  if (rest === "/events") {
    return method === "GET"
      ? Response.json(settled(id))
      : Response.json({ data: [] });
  }
  return Response.json({ id });
};

const bodyOf = async (request: Request) =>
  (await request.json()) as {
    readonly agent?: string;
    readonly model?: string;
    readonly name?: string;
  };

export const claudeFake = async (
  request: Request
): Promise<Response | null> => {
  const { pathname } = new URL(request.url);
  const route = `${request.method} ${pathname}`;
  if (route === "GET /anthropic/e2e/sessions") {
    return Response.json(sessions);
  }
  if (route === "POST /anthropic/e2e/reject") {
    rejecting = ((await request.json()) as { reject: boolean }).reject;
    return new Response(null, { status: 204 });
  }
  if (!pathname.startsWith(PREFIX)) {
    return null;
  }
  if (rejecting) {
    return Response.json(
      { type: "error", error: { type: "authentication_error" } },
      { status: 401 }
    );
  }
  if (route === `GET ${PREFIX}/environments`) {
    return Response.json({ data: [{ id: "env_e2e", name: "E2E sandbox" }] });
  }
  if (route === `GET ${PREFIX}/agents`) {
    return Response.json({ data: agents });
  }
  if (route === `POST ${PREFIX}/agents`) {
    const { model = "", name = "" } = await bodyOf(request);
    const agent = { id: `agent_e2e_${agents.length}`, model, name };
    agents.push(agent);
    return Response.json(agent);
  }
  if (route === `POST ${PREFIX}/sessions`) {
    const { agent } = await bodyOf(request);
    const session = {
      id: `sesn_e2e_${sessions.length}`,
      model: agents.find(({ id }) => id === agent)?.model ?? "",
    };
    sessions.push(session);
    return Response.json(session);
  }
  const match = SESSION.exec(pathname);
  return match?.[1] === undefined
    ? null
    : sessionRoute(request.method, match[1], match[2] ?? "");
};
