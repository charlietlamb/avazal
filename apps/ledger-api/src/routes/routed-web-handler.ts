import { HttpApp, HttpServerRequest } from "@effect/platform";
import { Effect } from "effect";

type WebHandler = (request: Request) => Promise<Response>;

export const fromRoutedWebHandler = (handler: WebHandler) =>
  Effect.flatMap(HttpServerRequest.HttpServerRequest, (routed) =>
    HttpApp.fromWebHandler((source) => {
      const url = new URL(routed.url, source.url);
      return handler(
        url.href === source.url ? source : new Request(url, source)
      );
    })
  );
