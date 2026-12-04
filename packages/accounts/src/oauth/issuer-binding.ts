import { APIError, getOAuthState } from "better-auth/api";
import { Effect, Either, Schema } from "effect";

export interface IssuerClients {
  readonly legacy?: boolean;
  readonly prefix: string;
}

class ForeignContinuation extends Schema.TaggedError<ForeignContinuation>()(
  "ForeignContinuation",
  {}
) {}

const LEGACY_CLIENT_ID = /^[A-Za-z]+$/;

const owns = (clients: IssuerClients, clientId: string | null) =>
  clientId !== null &&
  (clientId.startsWith(clients.prefix) ||
    (clients.legacy === true && LEGACY_CLIENT_ID.test(clientId)));

const signedQuery = (clients: IssuerClients) =>
  Schema.String.pipe(
    Schema.filter((query) =>
      owns(clients, new URLSearchParams(query).get("client_id"))
    )
  );

const continuations = (clients: IssuerClients) => {
  const query = Schema.optional(signedQuery(clients));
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

const verify = (check: Effect.Effect<unknown, unknown>) =>
  Effect.runPromise(
    check.pipe(
      Effect.mapError(() => new ForeignContinuation()),
      Effect.withSpan("OAuthIssuer.verifyContinuation"),
      Effect.either
    )
  );

export const carriesContinuation = (body: unknown) =>
  typeof body === "object" &&
  body !== null &&
  ("oauth_query" in body || "additionalData" in body);

export const issuerBinding = (clients: IssuerClients) => {
  const schemas = continuations(clients);
  return {
    body: async (body: unknown): Promise<undefined> => {
      if (
        Either.isLeft(await verify(Schema.decodeUnknown(schemas.body)(body)))
      ) {
        throw invalidIssuer();
      }
    },
    ownsPersisted: async () =>
      Either.isRight(
        await verify(
          Effect.promise(() => getOAuthState()).pipe(
            Effect.flatMap(Schema.decodeUnknown(schemas.persisted))
          )
        )
      ),
  };
};
