import {
  HttpClient,
  type HttpClientRequest,
  HttpClientResponse,
} from "@effect/platform";
import { Duration, Effect, Layer, Option, Redacted, Schedule } from "effect";
import { Jev } from "./jev";
import { JEV_TIMEOUT, JEV_URL, makeJev } from "./jev-live";
import {
  decodeJevRequest,
  JEV_MEMORY_MODEL,
  type JevAnswers,
  type JevRequest,
  jevReply,
} from "./jev-reply";

const requestBody = (request: HttpClientRequest.HttpClientRequest) =>
  request.body._tag === "Uint8Array"
    ? Option.getOrUndefined(
        decodeJevRequest(new TextDecoder().decode(request.body.body))
      )
    : undefined;

const respond = (
  request: HttpClientRequest.HttpClientRequest,
  status: number,
  body: unknown
) =>
  HttpClientResponse.fromWeb(
    request,
    new Response(JSON.stringify(body), {
      status,
      headers: { "content-type": "application/json" },
    })
  );

export const makeJevMemory = (
  answer: JevAnswers,
  latency: Duration.DurationInput = Duration.zero
) => {
  const calls: JevRequest[] = [];
  const statuses: number[] = [];
  let overloaded = 0;

  const client = HttpClient.make((request) =>
    Effect.sync(() => {
      const body = requestBody(request);
      if (overloaded > 0) {
        overloaded -= 1;
        statuses.push(429);
        return respond(request, 429, {});
      }
      if (!body) {
        statuses.push(400);
        return respond(request, 400, {});
      }
      calls.push(body);
      statuses.push(200);
      return respond(request, 200, jevReply(answer, body));
    }).pipe(Effect.delay(latency))
  );

  const layer = Layer.effect(
    Jev,
    makeJev({
      apiKey: Redacted.make("jev-memory"),
      model: JEV_MEMORY_MODEL,
      retrySchedule: Schedule.recurs(4),
      timeout: JEV_TIMEOUT,
      url: JEV_URL,
    })
  ).pipe(Layer.provide(Layer.succeed(HttpClient.HttpClient, client)));

  return {
    layer,
    calls: () => [...calls],
    statuses: () => [...statuses],
    overloadNext: (count: number) => {
      overloaded = count;
    },
    reset: () => {
      calls.length = 0;
      statuses.length = 0;
      overloaded = 0;
    },
  };
};
