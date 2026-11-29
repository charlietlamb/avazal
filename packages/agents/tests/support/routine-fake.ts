import {
  FetchHttpClient,
  HttpClient,
  type HttpClientRequest,
  HttpClientResponse,
} from "@effect/platform";
import { Effect, Layer, Redacted } from "effect";
import fixture from "../fixtures/routes/claude-routine.json";

export const ROUTINE_FIRE_URL =
  "https://api.anthropic.com/v1/claude_code/routines/trig_01test/fire";

export const ROUTINE_SESSION = {
  id: fixture.body.claude_code_session_id,
  url: fixture.body.claude_code_session_url,
};

export const ROUTINE_TOKEN = "sk-ant-oat01-routine-test";

export const routineSecret = {
  _tag: "Routine" as const,
  fireUrl: ROUTINE_FIRE_URL,
  token: Redacted.make(ROUTINE_TOKEN),
};

export const firedRoutines: HttpClientRequest.HttpClientRequest[] = [];

export const routineVendor = (
  reply: () => Response = () =>
    Response.json(fixture.body, { status: fixture.status })
) =>
  HttpClient.make((request) =>
    Effect.sync(() => {
      firedRoutines.push(request);
      return HttpClientResponse.fromWeb(request, reply());
    })
  );

export const RoutineFakeHttp = Layer.effect(
  HttpClient.HttpClient,
  Effect.map(HttpClient.HttpClient, (fetch) => {
    const routine = routineVendor();
    return HttpClient.make((request, url) =>
      url.href === ROUTINE_FIRE_URL
        ? routine.execute(request)
        : fetch.execute(request)
    );
  })
).pipe(Layer.provide(FetchHttpClient.layer));
