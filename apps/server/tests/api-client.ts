import { Effect, Layer } from "effect";
import { makeFetch } from "../src/app";
import {
  makePushVerifier,
  PushVerifier,
} from "../src/routes/webhooks/push-verifier";
import { WorkerHarness } from "./worker-harness";

const API = "http://127.0.0.1:3003";

export const ApiHarness = WorkerHarness.pipe(
  Layer.provideMerge(
    Layer.succeed(
      PushVerifier,
      makePushVerifier({
        jwksUrl: "http://127.0.0.1:9/certs",
        audience: "unused",
        serviceAccount: "unused",
      })
    )
  )
);

export const apiClient = (session: {
  readonly jar: { readonly header: () => string };
}) =>
  Effect.map(
    makeFetch,
    (fetch) =>
      (path: string, init: RequestInit = {}) =>
        Effect.promise(async () => {
          const response = await fetch(
            new Request(`${API}${path}`, {
              ...init,
              headers: {
                cookie: session.jar.header(),
                "content-type": "application/json",
              },
            })
          );
          const text = await response.text();
          return {
            status: response.status,
            body: text === "" ? undefined : JSON.parse(text),
          };
        })
  );
