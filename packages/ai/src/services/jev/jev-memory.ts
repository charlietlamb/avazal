import {
  HttpClient,
  type HttpClientRequest,
  HttpClientResponse,
} from "@effect/platform";
import { Duration, Effect, Layer, Record, Redacted, Schedule } from "effect";
import { JEV_TIMEOUT, JEV_URL, Jev, makeJev } from "./jev";

export interface JevRequest {
  readonly model: string;
  readonly questions: Readonly<Record<string, unknown>>;
  readonly state: unknown;
}

export type JevAnswers = (
  request: JevRequest
) => Readonly<Record<string, number>>;

export const JEV_MEMORY_MODEL = "jev-memory";

const requestBody = (request: HttpClientRequest.HttpClientRequest) =>
  request.body._tag === "Uint8Array"
    ? (JSON.parse(new TextDecoder().decode(request.body.body)) as JevRequest)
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
      return respond(request, 200, {
        model: JEV_MEMORY_MODEL,
        answers: Record.map(answer(body), (noul) => ({ type: "noul", noul })),
        usage: {
          input_tokens: Math.ceil(JSON.stringify(body.state).length / 4),
          output_tokens: 0,
        },
      });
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
