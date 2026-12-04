import { queryOptions } from "@tanstack/react-query";
import { Schema } from "effect";
import type { OAuthIssuer } from "@/oauth/oauth-issuer";

const Text = Schema.optionalWith(Schema.String, { nullable: true });

const OAuthApp = Schema.Struct({
  client_id: Schema.String,
  client_name: Text,
  client_uri: Text,
  logo_uri: Text,
});
export type OAuthApp = typeof OAuthApp.Type;

const Redirect = Schema.Struct({ url: Schema.String });

export const oauthAppQuery = (issuer: OAuthIssuer, clientId: string) =>
  queryOptions({
    queryKey: ["oauth", issuer.id, "app", clientId],
    queryFn: () =>
      issuer
        .post("/oauth2/public-client-prelogin", { client_id: clientId })
        .then(Schema.decodeUnknownPromise(OAuthApp)),
    staleTime: Number.POSITIVE_INFINITY,
    retry: false,
  });

export const answerConsent = (
  issuer: OAuthIssuer,
  answer: { readonly accept: boolean; readonly scope?: string }
) =>
  issuer
    .post("/oauth2/consent", answer)
    .then(Schema.decodeUnknownPromise(Redirect));
