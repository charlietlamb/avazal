import type { RunImage } from "@avazal/schema/agents/runs/image";
import { HttpClient, HttpClientRequest } from "@effect/platform";
import { Chunk, Effect, Option, Redacted, Schema, Stream } from "effect";
import type { Harness, HarnessClient, StartInput } from "../harness";
import { vendorSetting } from "../harness-config";
import {
  type HarnessError,
  harnessError,
  unlessHidden,
} from "../harness-error";
import { sseFrames } from "../sse-frames";
import { type VendorHttp, vendorHttp } from "../vendor-http";
import {
  type ClaudeEvent,
  claudeDecoder,
  decodeClaudeEvent,
  fromClaudeEvent,
  isSettled,
} from "./claude-events";

const SILENCE = "90 seconds";
const AGENT_NAME = "Avazal";
const AGENT_SYSTEM =
  "You are a coding agent started from Avazal on behalf of a teammate. Work in the sandbox and keep replies short and concrete.";

const Listed = Schema.Struct({
  data: Schema.Array(Schema.Unknown),
  next_page: Schema.optional(Schema.NullOr(Schema.String)),
});

const Named = Schema.Struct({ id: Schema.String, name: Schema.String });
const NamedList = Schema.Struct({ data: Schema.Array(Named) });
const Created = Schema.Struct({ id: Schema.String });

const sessionPath = (sessionId: string) =>
  `/sessions/${encodeURIComponent(sessionId)}`;

const userMessage = (text: string, images: readonly RunImage[] = []) => ({
  type: "user.message",
  content: [
    ...images.map(({ data, mimeType }) => ({
      type: "image",
      source: { type: "base64", media_type: mimeType, data },
    })),
    { type: "text", text },
  ],
});

const history = (
  api: VendorHttp,
  sessionId: string
): Effect.Effect<readonly ClaudeEvent[], HarnessError> =>
  Stream.paginateChunkEffect(Option.none<string>(), (page) =>
    api
      .json(
        HttpClientRequest.get(`${sessionPath(sessionId)}/events`).pipe(
          HttpClientRequest.setUrlParams({
            limit: "100",
            ...Option.match(page, {
              onNone: () => ({}),
              onSome: (token) => ({ page: token }),
            }),
          })
        ),
        Listed
      )
      .pipe(
        Effect.map(({ data, next_page }) => [
          Chunk.fromIterable(
            data.flatMap((item) => Option.toArray(decodeClaudeEvent(item)))
          ),
          Option.fromNullable(next_page).pipe(Option.map(Option.some)),
        ])
      )
  ).pipe(Stream.runCollect, Effect.map(Chunk.toReadonlyArray));

const after = (events: readonly ClaudeEvent[], cursor: Option.Option<string>) =>
  Option.match(cursor, {
    onNone: () => events,
    onSome: (id) => {
      const index = events.findIndex((event) => event.id === id);
      return index === -1 ? events : events.slice(index + 1);
    },
  });

const replay =
  (api: VendorHttp, sessionId: string) => (cursor: Option.Option<string>) =>
    Stream.unwrap(
      Effect.map(history(api, sessionId), (events) =>
        Stream.fromIterable([
          ...after(events, cursor)
            .flatMap(fromClaudeEvent)
            .map(({ end: _end, ...framed }) => framed),
          ...(isSettled(events)
            ? [
                {
                  event: null,
                  key: null,
                  cursor: Option.none(),
                  end: true,
                } as const,
              ]
            : []),
        ])
      )
    );

const postEvents = (
  api: VendorHttp,
  sessionId: string,
  events: readonly unknown[]
) =>
  api.send(
    HttpClientRequest.post(`${sessionPath(sessionId)}/events`).pipe(
      HttpClientRequest.bodyUnsafeJson({ events })
    )
  );

const environments = (api: VendorHttp) =>
  api.json(HttpClientRequest.get("/environments"), NamedList);

const environmentFor = (api: VendorHttp, targetId: string | null) =>
  targetId === null
    ? environments(api).pipe(
        Effect.flatMap(({ data }) =>
          Option.match(Option.fromNullable(data[0]), {
            onNone: () =>
              Effect.fail(
                harnessError("rejected", "Create a Claude environment first.")
              ),
            onSome: ({ id }) => Effect.succeed(id),
          })
        )
      )
    : Effect.succeed(targetId);

const vaultFor = (api: VendorHttp, input: StartInput) =>
  Effect.gen(function* () {
    const vault = yield* api.json(
      HttpClientRequest.post("/vaults").pipe(
        HttpClientRequest.bodyUnsafeJson({
          display_name: `Avazal run ${input.requestId}`,
        })
      ),
      Created
    );
    for (const [name, value] of Object.entries(input.secrets)) {
      yield* api.send(
        HttpClientRequest.post(
          `/vaults/${encodeURIComponent(vault.id)}/credentials`
        ).pipe(
          HttpClientRequest.bodyUnsafeJson({
            display_name: name,
            auth: {
              type: "environment_variable",
              secret_name: name,
              secret_value: value,
              networking:
                input.secretHosts.length === 0
                  ? { type: "unrestricted" }
                  : { type: "limited", allowed_hosts: input.secretHosts },
              injection_location: { header: true },
            },
          })
        )
      );
    }
    return vault.id;
  });

const claudeClient = (
  api: VendorHttp,
  agentId: Effect.Effect<string, HarnessError>
): HarnessClient => ({
  probe: environments(api).pipe(
    Effect.map(({ data }) => ({
      principal: "Claude API key",
      targets: data.map(({ id, name }) => ({ id, label: name })),
    }))
  ),
  start: Effect.fn("Claude.start")(function* (input) {
    const environment = yield* environmentFor(api, input.targetId);
    const vaults =
      Object.keys(input.secrets).length === 0
        ? []
        : [yield* vaultFor(api, input)];
    const session = yield* api.json(
      HttpClientRequest.post("/sessions").pipe(
        HttpClientRequest.bodyUnsafeJson({
          agent: yield* agentId,
          environment_id: environment,
          ...(vaults.length === 0 ? {} : { vault_ids: vaults }),
          title: input.title,
          metadata: { avazal_request: input.requestId },
        })
      ),
      Created
    );
    yield* postEvents(api, session.id, [
      userMessage(input.prompt, input.images),
    ]);
    return { id: session.id, url: null };
  }),
  find: (sessionId) =>
    unlessHidden(
      api.json(HttpClientRequest.get(sessionPath(sessionId)), Created)
    ).pipe(Effect.map(Option.map(({ id }) => ({ id, url: null })))),
  events: (sessionId, cursor) =>
    sseFrames(api, {
      cursor,
      silence: SILENCE,
      decode: claudeDecoder,
      replay: replay(api, sessionId),
      request: () =>
        HttpClientRequest.get(`${sessionPath(sessionId)}/events/stream`).pipe(
          HttpClientRequest.setHeader("accept", "text/event-stream"),
          HttpClientRequest.setUrlParam("event_deltas[]", "agent.message")
        ),
    }),
  send: (sessionId, message) =>
    postEvents(
      api,
      sessionId,
      message.delivery === "interrupt"
        ? [{ type: "user.interrupt" }, userMessage(message.text)]
        : [userMessage(message.text)]
    ),
  cancel: (sessionId) =>
    postEvents(api, sessionId, [{ type: "user.interrupt" }]).pipe(
      Effect.zipRight(
        api.send(HttpClientRequest.post(`${sessionPath(sessionId)}/archive`))
      )
    ),
});

const ensureAgent = (api: VendorHttp, model: string) =>
  api
    .json(
      HttpClientRequest.get("/agents").pipe(
        HttpClientRequest.setUrlParam("limit", "100")
      ),
      NamedList
    )
    .pipe(
      Effect.flatMap(({ data }) =>
        Option.match(
          Option.fromNullable(data.find(({ name }) => name === AGENT_NAME)),
          {
            onSome: ({ id }) => Effect.succeed(id),
            onNone: () =>
              api
                .json(
                  HttpClientRequest.post("/agents").pipe(
                    HttpClientRequest.bodyUnsafeJson({
                      name: AGENT_NAME,
                      model,
                      system: AGENT_SYSTEM,
                      tools: [{ type: "agent_toolset_20260401" }],
                    })
                  ),
                  Created
                )
                .pipe(Effect.map(({ id }) => id)),
          }
        )
      )
    );

export const claude: Harness = {
  id: "claude",
  connect: (key) =>
    Effect.gen(function* () {
      const model = yield* vendorSetting("AGENT_MODEL", "claude-sonnet-5-5");
      const api = vendorHttp(yield* HttpClient.HttpClient, {
        vendor: "Claude",
        baseUrl: yield* vendorSetting(
          "ANTHROPIC_API_URL",
          "https://api.anthropic.com/v1"
        ),
        headers: {
          "x-api-key": Redacted.value(key),
          "anthropic-version": "2026-10-21",
          "anthropic-beta": "managed-agents-2026-04-01",
        },
      });
      return claudeClient(api, yield* Effect.cached(ensureAgent(api, model)));
    }),
};
