import { Effect, Layer } from "effect";
import { makePushVerifier, PushVerifier } from "../src/adapters/push-verifier";
import { makeFetch } from "../src/app";
import type { DevSandboxShape } from "../src/dev/dev-sandbox";
import {
  servicesHarness,
  TEST_OUTBOX_CONFIG,
  workerHarness,
} from "./worker-harness";

const API = "http://127.0.0.1:3003";

export const UnusedPushVerifier = Layer.succeed(
  PushVerifier,
  makePushVerifier({
    jwksUrl: "http://127.0.0.1:9/certs",
    audience: "unused",
    serviceAccount: "unused",
  })
);

export const apiHarness = (
  sandbox: DevSandboxShape,
  outbox = TEST_OUTBOX_CONFIG
) =>
  workerHarness(sandbox, outbox).pipe(Layer.provideMerge(UnusedPushVerifier));

export const ApiHarness = apiHarness({ enabled: false });

export const apiWithoutWorker = (
  outbox = TEST_OUTBOX_CONFIG,
  sandbox: DevSandboxShape = { enabled: false }
) =>
  servicesHarness(sandbox, outbox).pipe(Layer.provideMerge(UnusedPushVerifier));

export type ApiCall = Effect.Effect.Success<ReturnType<typeof apiClient>>;

export const apiClient = (session: {
  readonly jar: { readonly header: () => string };
}) =>
  Effect.map(
    makeFetch,
    (fetch) =>
      (
        path: string,
        init: Omit<RequestInit, "headers"> & {
          readonly headers?: Readonly<Record<string, string>>;
        } = {}
      ) =>
        Effect.promise(async () => {
          const response = await fetch(
            new Request(`${API}${path}`, {
              ...init,
              headers: {
                cookie: session.jar.header(),
                "content-type": "application/json",
                ...init.headers,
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
