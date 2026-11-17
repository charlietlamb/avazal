import { HttpClient, HttpClientRequest } from "@effect/platform";
import { Effect, Option, Redacted, Schema, Stream } from "effect";
import type { Framed, Harness, HarnessClient } from "../harness";
import { vendorSetting } from "../harness-config";
import { harnessError, unlessHidden } from "../harness-error";
import { sseFrames } from "../sse-frames";
import { type VendorHttp, vendorHttp } from "../vendor-http";
import { CursorAgent, CursorRun, cursorDecoder } from "./cursor-events";

const SILENCE = "90 seconds";

const CursorMe = Schema.Struct({
  apiKeyName: Schema.String,
  userEmail: Schema.optional(Schema.String),
});

const CursorRepositories = Schema.Struct({
  items: Schema.Array(Schema.Struct({ url: Schema.String })),
});

const CreatedAgent = Schema.Struct({ agent: CursorAgent });

const GITHUB_PREFIX = /^https?:\/\/(?:www\.)?github\.com\//;

const agentPath = (agentId: string) => `/agents/${encodeURIComponent(agentId)}`;

const repoLabel = (url: string) => url.replace(GITHUB_PREFIX, "");

const cursorClient = (api: VendorHttp): HarnessClient => {
  const agent = (agentId: string) =>
    api.json(HttpClientRequest.get(agentPath(agentId)), CursorAgent);

  const latestRun = (agentId: string) =>
    Effect.flatMap(agent(agentId), ({ latestRunId }) =>
      latestRunId === undefined
        ? Effect.succeedNone
        : Effect.map(
            api.json(
              HttpClientRequest.get(
                `${agentPath(agentId)}/runs/${encodeURIComponent(latestRunId)}`
              ),
              CursorRun
            ),
            Option.some
          )
    );

  const pullRequests = (agentId: string) =>
    latestRun(agentId).pipe(
      Effect.map((run) =>
        Option.match(run, {
          onNone: () => [],
          onSome: ({ git }) =>
            (git?.branches ?? []).flatMap(({ prUrl }): Framed[] =>
              prUrl === undefined
                ? []
                : [
                    {
                      event: { _tag: "PullRequest", url: prUrl },
                      key: `pr:${prUrl}`,
                      cursor: Option.none(),
                    },
                  ]
            ),
        })
      ),
      Effect.orElseSucceed((): Framed[] => [])
    );

  return {
    probe: Effect.gen(function* () {
      const me = yield* api.json(HttpClientRequest.get("/me"), CursorMe);
      const repos = yield* api
        .json(HttpClientRequest.get("/repositories"), CursorRepositories)
        .pipe(Effect.orElseSucceed(() => ({ items: [] })));
      return {
        principal: me.userEmail ?? me.apiKeyName,
        targets: repos.items.map(({ url }) => ({
          id: url,
          label: repoLabel(url),
        })),
      };
    }),
    start: (input) =>
      api
        .json(
          HttpClientRequest.post("/agents").pipe(
            HttpClientRequest.bodyUnsafeJson({
              prompt: {
                text: input.prompt,
                ...(input.images.length === 0
                  ? {}
                  : {
                      images: input.images.map(({ data, mimeType }) => ({
                        data,
                        mimeType,
                      })),
                    }),
              },
              name: input.title.slice(0, 100),
              repos: input.targetId === null ? [] : [{ url: input.targetId }],
              autoCreatePR: input.targetId !== null,
              ...(Object.keys(input.secrets).length === 0
                ? {}
                : { envVars: input.secrets }),
            })
          ),
          CreatedAgent
        )
        .pipe(
          Effect.map(({ agent: created }) => ({
            id: created.id,
            url: created.url ?? null,
          }))
        ),
    find: (agentId) =>
      unlessHidden(agent(agentId)).pipe(
        Effect.map(
          Option.map((found) => ({ id: found.id, url: found.url ?? null }))
        )
      ),
    events: (agentId, cursor) =>
      sseFrames(api, {
        cursor,
        silence: SILENCE,
        decode: cursorDecoder,
        request: (after) =>
          HttpClientRequest.get(`${agentPath(agentId)}/stream`).pipe(
            HttpClientRequest.setHeader("accept", "text/event-stream"),
            Option.match(after, {
              onNone: () => (request) => request,
              onSome: (id) => HttpClientRequest.setHeader("last-event-id", id),
            })
          ),
      }).pipe(
        Stream.flatMap((framed) =>
          framed.event?._tag === "StateChanged" &&
          framed.event.state === "review"
            ? Stream.concat(
                Stream.make(framed),
                Stream.fromIterableEffect(pullRequests(agentId))
              )
            : Stream.make(framed)
        )
      ),
    send: (agentId, message) =>
      api.send(
        HttpClientRequest.post(`${agentPath(agentId)}/runs`).pipe(
          HttpClientRequest.bodyUnsafeJson({
            prompt: { text: message.text },
            ...(message.delivery === "steer" ? { delivery: "steer" } : {}),
          })
        )
      ),
    cancel: (agentId) =>
      latestRun(agentId).pipe(
        Effect.flatMap(
          Option.match({
            onNone: () =>
              Effect.fail(
                harnessError("rejected", "Cursor has no run to stop.")
              ),
            onSome: (run) =>
              api.send(
                HttpClientRequest.post(
                  `${agentPath(agentId)}/runs/${encodeURIComponent(run.id)}/cancel`
                )
              ),
          })
        )
      ),
  };
};

export const cursor: Harness = {
  id: "cursor",
  connect: (key) =>
    Effect.gen(function* () {
      const http = yield* HttpClient.HttpClient;
      return cursorClient(
        vendorHttp(http, {
          vendor: "Cursor",
          baseUrl: yield* vendorSetting(
            "CURSOR_API_URL",
            "https://api.cursor.com/v1"
          ),
          headers: { authorization: `Bearer ${Redacted.value(key)}` },
        })
      );
    }),
};
