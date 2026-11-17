import { AvazalApi } from "@avazal/schema/api/avazal-api";
import {
  HttpApiClient,
  type HttpApp,
  HttpClient,
  HttpClientError,
  HttpClientResponse,
  HttpServerRequest,
  HttpServerResponse,
} from "@effect/platform";
import { Context, Effect, Layer } from "effect";

export const INTERNAL_ORIGIN = "http://avazal.internal";

const toWebRequest = (
  request: Parameters<Parameters<typeof HttpClient.make>[0]>[0],
  url: URL
) =>
  new Request(url, {
    method: request.method,
    headers: request.headers,
    body:
      request.body._tag === "Uint8Array"
        ? new Blob([request.body.body as Uint8Array<ArrayBuffer>])
        : undefined,
  });

const makeClient = (app: HttpApp.Default) =>
  HttpApiClient.makeWith(AvazalApi, {
    baseUrl: INTERNAL_ORIGIN,
    httpClient: HttpClient.make((request, url) =>
      app.pipe(
        Effect.provideService(
          HttpServerRequest.HttpServerRequest,
          HttpServerRequest.fromWeb(toWebRequest(request, url))
        ),
        Effect.scoped,
        Effect.orDie,
        Effect.flatMap((response) => {
          const web = HttpClientResponse.fromWeb(
            request,
            HttpServerResponse.toWeb(response)
          );
          return web.status < 400
            ? Effect.succeed(web)
            : Effect.fail(
                new HttpClientError.ResponseError({
                  request,
                  response: web,
                  reason: "StatusCode",
                })
              );
        })
      )
    ),
  });

export type InternalClient = Effect.Effect.Success<
  ReturnType<typeof makeClient>
>;

export class InternalApi extends Context.Tag("@avazal/server/InternalApi")<
  InternalApi,
  InternalClient
>() {}

export const internalApiLayer = (app: HttpApp.Default) =>
  Layer.effect(InternalApi, makeClient(app));
