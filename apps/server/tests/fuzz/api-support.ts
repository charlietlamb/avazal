import { signUp } from "@avazal/testing/auth-session";
import { Effect, Option, Schema } from "effect";
import { makeFetch } from "../../src/app";
import { apiClient } from "../api-client";
import { withhold } from "../test-billing";
import {
  API_ORIGIN,
  authSession,
  openWorkspace,
} from "../worker/worker-harness";

const decodeCreated = Schema.decodeUnknownSync(
  Schema.Struct({ secret: Schema.String })
);

const ALL_SCOPES = ["chat:read", "chat:write"] as const;

export const bearerCall = (secret: string) =>
  Effect.map(
    makeFetch,
    (fetch) =>
      (path: string, body: unknown, method = "POST") =>
        Effect.promise(async () => {
          const response = await fetch(
            new Request(`${API_ORIGIN}${path}`, {
              method,
              headers: {
                accept: "application/json",
                "content-type": "application/json",
                authorization: `Bearer ${secret}`,
              },
              body: JSON.stringify(body),
            })
          );
          const text = await response.text();
          return {
            status: response.status,
            body: text === "" ? undefined : JSON.parse(text),
          };
        })
  );

export const memberWithKey = (slug: string) =>
  Effect.gen(function* () {
    const session = yield* authSession;
    const email = `${slug}@fuzz.test`;
    yield* signUp(session, email);
    const opened = yield* openWorkspace(email);
    const organizationId = Option.match(opened, {
      onNone: () => "",
      onSome: (found) => found.organizationId,
    });
    const call = yield* apiClient(session);
    const created = yield* call("/v1/agents/keys", {
      method: "POST",
      body: JSON.stringify({ name: "Fuzz agent", scopes: ALL_SCOPES }),
    });
    const { secret } = decodeCreated(created.body);
    return {
      call,
      organizationId,
      key: yield* bearerCall(secret),
      session,
    };
  });

export const withholdAll = (
  organizationId: string,
  features: readonly ("assistant" | "triggers")[]
) => Effect.forEach(features, (feature) => withhold(organizationId, feature));
