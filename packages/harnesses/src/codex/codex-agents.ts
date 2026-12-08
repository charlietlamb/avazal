import { HttpClient, HttpClientRequest } from "@effect/platform";
import { Chunk, Effect, Option, Schema, Stream } from "effect";
import type {
  Framed,
  Harness,
  SessionHarnessClient,
  StartInput,
} from "../harness";
import { vendorSetting } from "../harness-config";
import {
  type HarnessError,
  harnessError,
  unlessHidden,
} from "../harness-error";
import type { RunImage } from "../schema/image";
import { AGENT_MODELS } from "../schema/models";
import { sseFrames } from "../sse-frames";
import { bearer, type VendorHttp, vendorHttp } from "../vendor-http";
import {
  CodexTurn,
  codexDecoder,
  decodeCodexItem,
  fromCodexItem,
  fromCodexTurn,
} from "./codex-agents-events";

const SILENCE = "2 minutes";
const REPOSITORY = /^[\w.-]+\/[\w.-]+$/;
const INSTRUCTIONS =
  "You are a coding agent started from Avazal on behalf of a teammate. Keep replies short and concrete.";
const CREDENTIALS =
  'git config --global credential.https://github.com.helper \'!f() { test "$1" = get && echo username=x-access-token && echo "password=$GH_TOKEN"; }; f\'';

const Page = Schema.Struct({
  data: Schema.Array(Schema.Unknown),
  has_more: Schema.Boolean,
  last_id: Schema.NullOr(Schema.String),
});
const Turns = Schema.Struct({ data: Schema.Array(CodexTurn) });
const Created = Schema.Struct({ id: Schema.String });

const sessionPath = (sessionId: string) =>
  `/agents/sessions/${encodeURIComponent(sessionId)}`;

const message = (text: string, images: readonly RunImage[] = []) => ({
  type: "agent.session.input.message",
  input: [
    {
      role: "user",
      content: [
        ...images.map(({ data, mimeType }) => ({
          type: "input_image",
          image_url: `data:${mimeType};base64,${data}`,
        })),
        { type: "input_text", text },
      ],
    },
  ],
});

const CANCEL = { type: "agent.session.input.cancel" };

const repositoryOf = (targetId: string | null) =>
  targetId === null || REPOSITORY.test(targetId)
    ? Effect.succeed(Option.fromNullable(targetId))
    : Effect.fail(
        harnessError(
          "rejected",
          "Codex needs a GitHub repository as owner/repo."
        )
      );

const workIn = (repository: string) =>
  `Work in /workspace/${repository.split("/")[1]}, a clone of github.com/${repository}. When the change is ready, push a branch and open a pull request with the GH_TOKEN environment variable (gh pr create, or the GitHub REST API), then reply with the pull request URL.`;

const sessionBody = (input: StartInput, repository: Option.Option<string>) => ({
  agent: {
    model: input.model ?? AGENT_MODELS.codex.fallback,
    instructions: [
      INSTRUCTIONS,
      input.instructions,
      Option.getOrUndefined(Option.map(repository, workIn)),
    ]
      .filter(Boolean)
      .join(" "),
  },
  environment: {
    type: "openai_hosted",
    network: { access: "enabled" },
    env: input.secrets,
    setup_commands: Option.match(repository, {
      onNone: () => [],
      onSome: (repo) => [
        { command: CREDENTIALS },
        { command: `git clone https://github.com/${repo}.git` },
      ],
    }),
  },
  input: message(input.prompt, input.images).input,
  metadata: { avazal_request: input.requestId },
});

const items = (api: VendorHttp, sessionId: string) =>
  Stream.paginateChunkEffect(Option.none<string>(), (after) =>
    api
      .json(
        HttpClientRequest.get(`${sessionPath(sessionId)}/items`).pipe(
          HttpClientRequest.setUrlParams({
            order: "asc",
            limit: "100",
            ...Option.match(after, {
              onNone: () => ({}),
              onSome: (id) => ({ after: id }),
            }),
          })
        ),
        Page
      )
      .pipe(
        Effect.map(({ data, has_more, last_id }) => [
          Chunk.fromIterable(
            data.flatMap((item) => Option.toArray(decodeCodexItem(item)))
          ),
          has_more && last_id !== null
            ? Option.some(Option.some(last_id))
            : Option.none(),
        ])
      )
  ).pipe(Stream.runCollect, Effect.map(Chunk.toReadonlyArray));

const latestTurn = (api: VendorHttp, sessionId: string) =>
  api
    .json(
      HttpClientRequest.get(`${sessionPath(sessionId)}/turns`).pipe(
        HttpClientRequest.setUrlParams({ order: "desc", limit: "20" })
      ),
      Turns
    )
    .pipe(
      Effect.map(({ data }) =>
        Option.fromNullable(
          data.find(
            (turn) =>
              turn.subagent_id === undefined || turn.subagent_id === null
          )
        )
      )
    );

const replay =
  (api: VendorHttp, sessionId: string) =>
  (): Stream.Stream<Framed, HarnessError> =>
    Stream.unwrap(
      Effect.map(
        Effect.all([items(api, sessionId), latestTurn(api, sessionId)], {
          concurrency: 2,
        }),
        ([saved, turn]) =>
          Stream.fromIterable([
            ...saved.flatMap(fromCodexItem),
            ...Option.match(turn, { onNone: () => [], onSome: fromCodexTurn }),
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

const codexClient = (api: VendorHttp): SessionHarnessClient => ({
  probe: api
    .json(
      HttpClientRequest.get("/agents/sessions").pipe(
        HttpClientRequest.setUrlParam("limit", "1")
      ),
      Page
    )
    .pipe(Effect.as({ principal: "OpenAI API key", targets: [] })),
  start: Effect.fn("Codex.start")(function* (input) {
    const repository = yield* repositoryOf(input.targetId);
    const session = yield* api.json(
      HttpClientRequest.post("/agents/sessions").pipe(
        HttpClientRequest.setHeader("idempotency-key", input.requestId),
        HttpClientRequest.bodyUnsafeJson(sessionBody(input, repository))
      ),
      Created,
      { omitErrorDetail: true }
    );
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
      decode: codexDecoder,
      replay: replay(api, sessionId),
      request: () =>
        HttpClientRequest.get(`${sessionPath(sessionId)}/events`).pipe(
          HttpClientRequest.setHeader("accept", "text/event-stream"),
          HttpClientRequest.setUrlParams({
            stream: "true",
            include_obfuscation: "false",
          })
        ),
    }),
  send: (sessionId, followUp) =>
    postEvents(
      api,
      sessionId,
      followUp.delivery === "interrupt"
        ? [CANCEL, message(followUp.text)]
        : [message(followUp.text)]
    ),
  cancel: (sessionId) => postEvents(api, sessionId, [CANCEL]),
});

export const codex: Harness = {
  id: "codex",
  repositories: "github",
  http: (token) =>
    Effect.gen(function* () {
      const api = vendorHttp(yield* HttpClient.HttpClient, {
        vendor: "Codex",
        baseUrl: yield* vendorSetting(
          "OPENAI_API_URL",
          "https://api.openai.com/v1"
        ),
        headers: { "openai-beta": "agents=v1" },
        token,
        authorize: bearer,
      });
      return codexClient(api);
    }),
};
