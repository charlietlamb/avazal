import { HttpClient, HttpClientRequest } from "@effect/platform";
import { Array as Arr, Effect, Option, Redacted, Schema, Stream } from "effect";
import type { Harness, SessionHarnessClient, TokenSource } from "../harness";
import { vendorSetting } from "../harness-config";
import {
  type HarnessError,
  harnessError,
  unlessHidden,
} from "../harness-error";
import { polled } from "../polled";
import { sseFrames } from "../sse-frames";
import { bearer, type VendorHttp, vendorHttp } from "../vendor-http";
import { type HopliteApi, mcpApi, restApi } from "./hoplite-api";
import {
  HopliteEvents,
  HopliteMessages,
  hopliteDecoder,
  hopliteFrames,
  type Messages,
} from "./hoplite-events";

const SILENCE = "45 seconds";
const POLL = { every: "2 seconds", max: "15 seconds" } as const;
const EVENTS_PAGE = 100;
const RECENT_MESSAGES = 100;
const KEY_PREFIX = "hop_";

const Projects = Schema.Struct({
  projects: Schema.Array(
    Schema.Struct({ id: Schema.String, name: Schema.String })
  ),
});
const ThreadReply = Schema.Struct({
  thread: Schema.Struct({ id: Schema.String }),
});
const ActiveRun = Schema.Struct({
  activeRun: Schema.NullOr(Schema.Struct({ runId: Schema.String })),
});
const Accepted = Schema.Unknown;

interface Route {
  readonly api: HopliteApi;
  readonly keyed: boolean;
}

const threadPath = (threadId: string) =>
  `/api/threads/${encodeURIComponent(threadId)}`;

const threadUrl = (threadId: string) =>
  `https://app.hoplite.sh/threads/${encodeURIComponent(threadId)}`;

const hopliteClient = (
  vendor: VendorHttp,
  routed: Effect.Effect<Route, HarnessError>
): SessionHarnessClient => {
  const api: HopliteApi = {
    json: (call, schema) =>
      Effect.flatMap(routed, (picked) => picked.api.json(call, schema)),
  };

  const messagesOf = (threadId: string): Messages =>
    api
      .json(
        {
          method: "GET",
          path: `${threadPath(threadId)}/messages`,
          query: { limit: RECENT_MESSAGES, activityLimit: 0 },
        },
        HopliteMessages
      )
      .pipe(Effect.map(({ messages }) => messages));

  const streamed = (threadId: string, cursor: Option.Option<string>) =>
    sseFrames(vendor, {
      cursor,
      silence: SILENCE,
      decode: hopliteDecoder(messagesOf(threadId)),
      request: (after) =>
        HttpClientRequest.get("/api/events/stream").pipe(
          HttpClientRequest.setUrlParam("threadId", threadId),
          HttpClientRequest.setHeader("accept", "text/event-stream"),
          Option.match(after, {
            onNone: () => (request) => request,
            onSome: (id) => HttpClientRequest.setHeader("last-event-id", id),
          })
        ),
    });

  const pollEvents = (threadId: string, cursor: Option.Option<string>) => {
    const frames = hopliteFrames(messagesOf(threadId));
    return polled(
      cursor,
      (after) =>
        Effect.gen(function* () {
          const { events } = yield* api.json(
            {
              method: "GET",
              path: "/api/events",
              query: {
                threadId,
                limit: EVENTS_PAGE,
                ...Option.match(after, {
                  onNone: () => ({}),
                  onSome: (value) => ({ cursor: value }),
                }),
              },
            },
            HopliteEvents
          );
          const items = (yield* Effect.forEach(events, frames)).flat();
          return {
            items,
            next: Option.orElse(
              Option.map(Arr.last(events), ({ cursor: next }) => next),
              () => after
            ),
            final: items.some((framed) => framed.end === true),
          };
        }),
      POLL
    );
  };

  return {
    probe: Effect.gen(function* () {
      const { keyed } = yield* routed;
      const { projects } = yield* api.json(
        { method: "GET", path: "/api/projects" },
        Projects
      );
      return {
        principal: keyed ? "Hoplite API key" : "Hoplite account",
        targets: projects.map(({ id, name }) => ({ id, label: name })),
      };
    }),
    start: Effect.fn("Hoplite.start")(function* (input) {
      if (input.targetId === null) {
        return yield* harnessError("rejected", "Pick a Hoplite project.");
      }
      const { thread } = yield* api.json(
        {
          method: "POST",
          path: "/api/threads",
          idempotencyKey: input.requestId,
          body: {
            projectId: input.targetId,
            prompt: input.prompt,
            title: input.title,
          },
        },
        ThreadReply
      );
      return { id: thread.id, url: threadUrl(thread.id) };
    }),
    find: (threadId) =>
      unlessHidden(
        api.json({ method: "GET", path: threadPath(threadId) }, ThreadReply)
      ).pipe(
        Effect.map(
          Option.map(({ thread }) => ({
            id: thread.id,
            url: threadUrl(thread.id),
          }))
        )
      ),
    events: (threadId, cursor) =>
      Stream.unwrap(
        Effect.map(routed, ({ keyed }) =>
          keyed ? streamed(threadId, cursor) : pollEvents(threadId, cursor)
        )
      ),
    send: (threadId, message) =>
      api
        .json(
          {
            method: "POST",
            path: `${threadPath(threadId)}/messages`,
            body: { content: message.text },
          },
          Accepted
        )
        .pipe(Effect.asVoid, Effect.withSpan("Hoplite.send")),
    cancel: Effect.fn("Hoplite.cancel")(function* (threadId) {
      const { activeRun } = yield* api.json(
        { method: "GET", path: `${threadPath(threadId)}/active-run` },
        ActiveRun
      );
      if (activeRun === null) {
        return;
      }
      yield* api.json(
        {
          method: "POST",
          path: `${threadPath(threadId)}/stop`,
          body: { runId: activeRun.runId },
        },
        Accepted
      );
    }),
  };
};

const routeOf =
  (rest: HopliteApi, mcp: HopliteApi) =>
  (token: Redacted.Redacted<string>): Route =>
    Redacted.value(token).startsWith(KEY_PREFIX)
      ? { api: rest, keyed: true }
      : { api: mcp, keyed: false };

export const hoplite: Harness = {
  id: "hoplite",
  http: (token: TokenSource) =>
    Effect.gen(function* () {
      const vendor = vendorHttp(yield* HttpClient.HttpClient, {
        vendor: "Hoplite",
        baseUrl: yield* vendorSetting(
          "HOPLITE_API_URL",
          "https://api.hoplite.sh"
        ),
        token,
        authorize: bearer,
      });
      return hopliteClient(
        vendor,
        Effect.map(token, routeOf(restApi(vendor), mcpApi(vendor)))
      );
    }),
};
