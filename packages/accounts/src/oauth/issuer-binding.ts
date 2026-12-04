import { APIError, getOAuthState } from "better-auth/api";
import { Schema } from "effect";

export interface IssuerClients {
  readonly legacy?: boolean;
  readonly prefix: string;
}

const LEGACY_CLIENT_ID = /^[A-Za-z]+$/;

const owns = (clients: IssuerClients, clientId: string | null) =>
  clientId !== null &&
  (clientId.startsWith(clients.prefix) ||
    (clients.legacy === true && LEGACY_CLIENT_ID.test(clientId)));

const continuations = (clients: IssuerClients) => {
  const query = Schema.optional(
    Schema.String.pipe(
      Schema.filter((signed) =>
        owns(clients, new URLSearchParams(signed).get("client_id"))
      )
    )
  );
  return {
    body: Schema.Struct({
      oauth_query: query,
      additionalData: Schema.optional(
        Schema.Struct({ query: Schema.optional(Schema.Never) })
      ),
    }),
    persisted: Schema.NullOr(Schema.Struct({ query })),
  };
};

const invalidIssuer = () =>
  new APIError("BAD_REQUEST", {
    error: "invalid_issuer",
    error_description: "This sign-in belongs to another Avazal app",
  });

export const carriesContinuation = (body: unknown) =>
  typeof body === "object" &&
  body !== null &&
  ("oauth_query" in body || "additionalData" in body);

export const issuerBinding = (clients: IssuerClients) => {
  const schemas = continuations(clients);
  const ownsBody = Schema.is(schemas.body);
  const ownsState = Schema.is(schemas.persisted);
  return {
    verify: (body: unknown) => {
      if (!ownsBody(body)) {
        throw invalidIssuer();
      }
    },
    ownsPersisted: () => getOAuthState().then(ownsState, () => false),
  };
};
