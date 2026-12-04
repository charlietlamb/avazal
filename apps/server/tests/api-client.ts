import { Auth } from "@avazal/auth";
import type { Member } from "@avazal/schema/principal";
import { Effect, Layer, Option } from "effect";
import { makePushVerifier, PushVerifier } from "../src/adapters/push-verifier";
import { makeFetch } from "../src/app";
import type { DevSandboxShape } from "../src/dev/dev-sandbox";
import {
  API_ORIGIN,
  authSession,
  servicesHarness,
  signUpAndOpen,
  TEST_OUTBOX_CONFIG,
  workerHarness,
} from "./worker/worker-harness";

export const UnusedPushVerifier = Layer.succeed(
  PushVerifier,
  makePushVerifier({
    jwksUrl: "http://127.0.0.1:9/certs",
    audience: ["unused"],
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
            new Request(`${API_ORIGIN}${path}`, {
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

export const teammateOf = (
  owner: Pick<Member, "organizationId">,
  email: string
) =>
  Effect.gen(function* () {
    const auth = yield* Auth;
    const session = yield* authSession;
    const opened = yield* signUpAndOpen(session, email);
    if (Option.isNone(opened)) {
      return yield* Effect.die("no workspace opened");
    }
    yield* Effect.promise(() =>
      auth.api.addMember({
        body: {
          userId: opened.value.userId,
          organizationId: owner.organizationId,
          role: "member",
        },
      })
    );
    yield* Effect.promise(() =>
      session.post("/api/auth/organization/set-active", {
        organizationId: owner.organizationId,
      })
    );
    return yield* apiClient(session);
  });
