import { afterAll, describe, expect, test } from "bun:test";
import { FetchHttpClient } from "@effect/platform";
import {
  ConfigProvider,
  Effect,
  Layer,
  Option,
  Redacted,
  Stream,
} from "effect";
import { codex } from "../src/codex/codex-agents";
import type { StartInput } from "../src/harness";

const fixture = await Bun.file(
  new URL("fixtures/codex-agents-stream.sse", import.meta.url)
).text();

interface Seen {
  readonly body: unknown;
  readonly headers: Headers;
  readonly method: string;
  readonly path: string;
}

const seen: Seen[] = [];

const json = (body: unknown) => Response.json(body);

const server = Bun.serve({
  port: 0,
  fetch: async (request) => {
    const url = new URL(request.url);
    const text = request.method === "POST" ? await request.text() : "";
    seen.push({
      method: request.method,
      path: `${url.pathname}${url.search}`,
      headers: request.headers,
      body: text === "" ? null : JSON.parse(text),
    });
    if (url.pathname === "/v1/agents/sessions" && request.method === "POST") {
      return json({ id: "sess_123", object: "agent.session" });
    }
    if (url.pathname === "/v1/agents/sessions") {
      return json({ data: [], has_more: false, last_id: null });
    }
    if (url.pathname.endsWith("/items") || url.pathname.endsWith("/turns")) {
      return json({ data: [], has_more: false, last_id: null });
    }
    if (url.pathname.endsWith("/events") && request.method === "GET") {
      return new Response(fixture, {
        headers: { "content-type": "text/event-stream" },
      });
    }
    if (url.pathname.endsWith("/events")) {
      return json({});
    }
    return json({ id: "sess_123" });
  },
});

afterAll(() => server.stop(true));

const run = <A, E>(
  use: (
    client: Effect.Effect.Success<ReturnType<typeof codex.http>>
  ) => Effect.Effect<A, E>
) =>
  Effect.runPromise(
    codex.http(Effect.succeed(Redacted.make("sk-proj-test"))).pipe(
      Effect.flatMap(use),
      Effect.provide(
        Layer.merge(
          FetchHttpClient.layer,
          Layer.setConfigProvider(
            ConfigProvider.fromJson({
              OPENAI_API_URL: `http://localhost:${server.port}/v1`,
            })
          )
        )
      )
    )
  );

const input: StartInput = {
  captainId: null,
  images: [],
  model: "gpt-6.1-terra",
  prompt: "Fix the README typo",
  requester: { email: "alice@example.com", name: "Alice" },
  requestId: "arun_1",
  secrets: { GH_TOKEN: "ghs_test" },
  targetId: "example-fixture/sample-repo",
  title: "Fix the README typo",
};

const last = (method: string, suffix: string) =>
  seen.findLast((call) => call.method === method && call.path.endsWith(suffix));

describe("codex Agents API client", () => {
  test("probe checks the key can list sessions", async () => {
    const probe = await run((client) => client.probe);
    expect(probe).toEqual({ principal: "OpenAI API key", targets: [] });
    const call = last("GET", "/v1/agents/sessions?limit=1");
    expect(call?.headers.get("authorization")).toBe("Bearer sk-proj-test");
    expect(call?.headers.get("openai-beta")).toBe("agents=v1");
  });

  test("start clones the repository with the install token and opens a session", async () => {
    const started = await run((client) => client.start(input));
    expect(started).toEqual({ id: "sess_123", url: null });
    const call = last("POST", "/v1/agents/sessions");
    expect(call?.headers.get("idempotency-key")).toBe("arun_1");
    expect(call?.body).toMatchObject({
      agent: { model: "gpt-6.1-terra" },
      environment: {
        type: "openai_hosted",
        network: { access: "enabled" },
        env: { GH_TOKEN: "ghs_test" },
        setup_commands: [
          {
            command: expect.stringContaining(
              "credential.https://github.com.helper"
            ),
          },
          {
            command:
              "git clone https://github.com/example-fixture/sample-repo.git",
          },
        ],
      },
      input: [
        {
          role: "user",
          content: [{ type: "input_text", text: "Fix the README typo" }],
        },
      ],
      metadata: { avazal_request: "arun_1" },
    });
    expect(JSON.stringify(call?.body)).toContain("/workspace/sample-repo");
  });

  test("start refuses a target that is not owner/repo", async () => {
    const failed = await run((client) =>
      Effect.flip(
        client.start({
          ...input,
          targetId: "example-fixture/sample-repo; rm -rf /",
        })
      )
    );
    expect(failed.reason).toBe("rejected");
  });

  test("events stream steps, text and the pull request until the turn ends", async () => {
    const framed = await run((client) =>
      Stream.runCollect(client.events("sess_123", Option.none()))
    );
    const events = [...framed].flatMap(({ event }) =>
      event === null ? [] : [event._tag]
    );
    expect(events).toContain("StepStarted");
    expect(events).toContain("StepFinished");
    expect(events).toContain("TextDone");
    expect(events).toContain("PullRequest");
    expect([...framed].at(-1)).toMatchObject({
      event: { _tag: "StateChanged", state: "review" },
      end: true,
    });
    expect(
      last("GET", "/events?stream=true&include_obfuscation=false")
    ).toBeDefined();
    expect(last("GET", "/items?order=asc&limit=100")).toBeDefined();
  });

  test("a follow-up steers with a message and an interrupt cancels first", async () => {
    await run((client) =>
      client.send("sess_123", {
        text: "Also fix CONTRIBUTING",
        delivery: "steer",
      })
    );
    expect(last("POST", "/sess_123/events")?.body).toEqual({
      events: [
        {
          type: "agent.session.input.message",
          input: [
            {
              role: "user",
              content: [{ type: "input_text", text: "Also fix CONTRIBUTING" }],
            },
          ],
        },
      ],
    });
    await run((client) =>
      client.send("sess_123", {
        text: "Stop and do this",
        delivery: "interrupt",
      })
    );
    expect(last("POST", "/sess_123/events")?.body).toMatchObject({
      events: [
        { type: "agent.session.input.cancel" },
        { type: "agent.session.input.message" },
      ],
    });
  });

  test("cancel stops the active turn", async () => {
    await run((client) => client.cancel("sess_123"));
    expect(last("POST", "/sess_123/events")?.body).toEqual({
      events: [{ type: "agent.session.input.cancel" }],
    });
  });
});
