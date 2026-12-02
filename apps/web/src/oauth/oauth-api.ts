import { queryOptions } from "@tanstack/react-query";
import { Schema } from "effect";
import { authClient } from "@/lib/auth/auth-client";
import { unwrap } from "@/lib/auth/auth-result";

const Text = Schema.optionalWith(Schema.String, { nullable: true });

const OAuthApp = Schema.Struct({
  client_id: Schema.String,
  client_name: Text,
  client_uri: Text,
  logo_uri: Text,
});
export type OAuthApp = typeof OAuthApp.Type;

const Redirect = Schema.Struct({ url: Schema.String });

const post = <A, I>(path: string, schema: Schema.Schema<A, I>, body: object) =>
  unwrap(authClient.$fetch<unknown>(path, { method: "POST", body })).then(
    Schema.decodeUnknownPromise(schema)
  );

export const oauthAppQuery = (clientId: string) =>
  queryOptions({
    queryKey: ["oauth", "app", clientId],
    queryFn: () =>
      post("/oauth2/public-client-prelogin", OAuthApp, { client_id: clientId }),
    staleTime: Number.POSITIVE_INFINITY,
    retry: false,
  });

export const answerConsent = (answer: {
  readonly accept: boolean;
  readonly scope?: string;
}) => post("/oauth2/consent", Redirect, answer);
