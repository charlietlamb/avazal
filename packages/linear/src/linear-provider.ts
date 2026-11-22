import {
  isLinearIdentifier,
  type LinearComment,
  type LinearCommentPage,
  type LinearIssue,
  type LinearIssueCreate,
  type LinearIssueKey,
  type LinearIssuePage,
  type LinearIssueUpdate,
  type LinearTeam,
  type LinearView,
  type LinearWorkspace,
} from "@avazal/schema/linear/linear";
import {
  HttpClient,
  HttpClientRequest,
  type HttpClientResponse,
} from "@effect/platform";
import {
  Clock,
  Context,
  Effect,
  Layer,
  Option,
  Redacted,
  Schema,
} from "effect";
import { LINEAR_OPERATIONS, type LinearOperation } from "./graphql/operations";
import { LinearConfig } from "./linear-config";
import {
  type LinearError,
  LinearInvalid,
  LinearUnauthorized,
  LinearUnavailable,
} from "./linear-errors";

const SCOPES = "read,write,issues:create,comments:create";
const CALL_TIMEOUT = "10 seconds";
const AUTH_CODES: ReadonlySet<string> = new Set([
  "AUTHENTICATION_ERROR",
  "FORBIDDEN",
]);

type Token = Redacted.Redacted<string>;

export interface LinearTokens {
  readonly accessToken: Token;
  readonly expiresAt: Date;
  readonly refreshToken: Token;
}

export type IssueScope =
  | { readonly _tag: "Team"; readonly teamId: string }
  | { readonly _tag: "View"; readonly viewId: string }
  | { readonly _tag: "Assignee"; readonly email: string }
  | { readonly _tag: "Keys"; readonly keys: readonly LinearIssueKey[] };

type Reply<A> = Effect.Effect<A, LinearError>;

export interface LinearActor {
  readonly avatarUrl: string | null;
  readonly name: string;
}

export interface LinearProviderShape {
  readonly authorizeUrl: (
    state: string,
    redirectUri: string
  ) => Option.Option<string>;
  readonly comment: (
    token: Token,
    issueId: string,
    body: string,
    actor: LinearActor
  ) => Reply<LinearComment>;
  readonly comments: (
    token: Token,
    issueId: string,
    cursor?: string
  ) => Reply<LinearCommentPage>;
  readonly configured: boolean;
  readonly create: (
    token: Token,
    input: LinearIssueCreate,
    actor: LinearActor
  ) => Reply<LinearIssue>;
  readonly exchange: (code: string, redirectUri: string) => Reply<LinearTokens>;
  readonly issues: (
    token: Token,
    scope: IssueScope,
    cursor?: string
  ) => Reply<LinearIssuePage>;
  readonly refresh: (refreshToken: Token) => Reply<LinearTokens>;
  readonly revoke: (token: Token) => Effect.Effect<void>;
  readonly teams: (token: Token) => Reply<readonly LinearTeam[]>;
  readonly update: (
    token: Token,
    issueId: string,
    update: LinearIssueUpdate
  ) => Reply<LinearIssue>;
  readonly views: (token: Token) => Reply<readonly LinearView[]>;
  readonly workspace: (token: Token) => Reply<LinearWorkspace>;
}

export class LinearProvider extends Context.Tag(
  "@avazal/linear/LinearProvider"
)<LinearProvider, LinearProviderShape>() {}

const TokenReply = Schema.Struct({
  access_token: Schema.NonEmptyString,
  refresh_token: Schema.NonEmptyString,
  expires_in: Schema.Positive,
});

const GraphqlReply = Schema.Struct({
  data: Schema.optional(Schema.Unknown),
  errors: Schema.optional(
    Schema.Array(
      Schema.Struct({
        extensions: Schema.optional(
          Schema.Struct({
            code: Schema.optional(Schema.String),
            userError: Schema.optional(Schema.Boolean),
          })
        ),
      })
    )
  ),
});

const unavailable = (reason: string) => new LinearUnavailable({ reason });

const creditTo = ({ name, avatarUrl }: LinearActor) => ({
  createAsUser: name,
  ...(avatarUrl === null ? {} : { displayIconUrl: avatarUrl }),
});

const keysFilter = (keys: readonly LinearIssueKey[]) => {
  const ids = keys.filter((key) => !isLinearIdentifier(key));
  return {
    or: [
      ...(ids.length === 0 ? [] : [{ id: { in: ids } }]),
      ...keys.filter(isLinearIdentifier).map((identifier) => {
        const [team, number] = identifier.split("-");
        return { team: { key: { eq: team } }, number: { eq: Number(number) } };
      }),
    ],
  };
};

export const LinearProviderLive = Layer.effect(
  LinearProvider,
  Effect.gen(function* () {
    const http = yield* HttpClient.HttpClient;
    const { apiOrigin, appOrigin, app } = yield* LinearConfig;

    const send = (request: HttpClientRequest.HttpClientRequest) =>
      http.execute(request).pipe(
        Effect.flatMap((response: HttpClientResponse.HttpClientResponse) =>
          Effect.map(response.json, (body) => ({
            status: response.status,
            body,
          }))
        ),
        Effect.scoped,
        Effect.mapError(() => unavailable("unreachable")),
        Effect.timeoutFail({
          duration: CALL_TIMEOUT,
          onTimeout: () => unavailable("timed out"),
        })
      );

    const graphql = <A, I>(
      token: Token,
      { name, query, data }: LinearOperation<A, I>,
      variables: Readonly<Record<string, unknown>> = {}
    ) =>
      HttpClientRequest.post(`${apiOrigin}/graphql`).pipe(
        HttpClientRequest.bearerToken(Redacted.value(token)),
        HttpClientRequest.bodyUnsafeJson({
          query,
          operationName: name,
          variables,
        }),
        send,
        Effect.flatMap(({ status, body }): Reply<A> => {
          const reply = Schema.decodeUnknownOption(GraphqlReply)(body);
          const errors = Option.match(reply, {
            onNone: () => [],
            onSome: ({ errors = [] }) => errors,
          });
          const codes = errors.flatMap((error) => error.extensions?.code ?? []);
          if (status === 401 || codes.some((code) => AUTH_CODES.has(code))) {
            return Effect.fail(new LinearUnauthorized());
          }
          if (
            errors.some(
              ({ extensions }) =>
                extensions?.userError === true ||
                extensions?.code === "INPUT_ERROR"
            )
          ) {
            return Effect.fail(
              new LinearInvalid({ reason: codes[0] ?? "invalid input" })
            );
          }
          return Schema.decodeUnknown(data)(
            Option.getOrUndefined(reply)?.data
          ).pipe(
            Effect.mapError(() => unavailable(codes[0] ?? `status ${status}`))
          );
        }),
        Effect.withSpan(`LinearProvider.${name}`)
      );

    const grant = (params: Readonly<Record<string, string>>) =>
      Option.match(app, {
        onNone: () => Effect.fail(unavailable("not configured")),
        onSome: ({ clientId, clientSecret }) =>
          HttpClientRequest.post(`${apiOrigin}/oauth/token`).pipe(
            HttpClientRequest.bodyUrlParams({
              ...params,
              client_id: clientId,
              client_secret: Redacted.value(clientSecret),
            }),
            send,
            Effect.flatMap(
              ({ status, body }): Reply<typeof TokenReply.Type> => {
                if (status === 400 || status === 401) {
                  return Effect.fail(new LinearUnauthorized());
                }
                return Schema.decodeUnknown(TokenReply)(body).pipe(
                  Effect.mapError(() => unavailable(`token status ${status}`))
                );
              }
            ),
            Effect.zipWith(Clock.currentTimeMillis, (reply, now) => ({
              accessToken: Redacted.make(reply.access_token),
              refreshToken: Redacted.make(reply.refresh_token),
              expiresAt: new Date(now + reply.expires_in * 1000),
            })),
            Effect.withSpan("LinearProvider.grant", {
              attributes: { grant: params.grant_type },
            })
          ),
      });

    const issuesWhere = (
      token: Token,
      filter: unknown,
      after: string | null,
      includeArchived = false
    ) =>
      Effect.map(
        graphql(token, LINEAR_OPERATIONS.Issues, {
          filter,
          after,
          includeArchived,
        }),
        ({ issues }) => issues
      );

    return LinearProvider.of({
      configured: Option.isSome(app),
      authorizeUrl: (state, redirectUri) =>
        Option.map(app, ({ clientId }) => {
          const url = new URL("/oauth/authorize", appOrigin);
          url.search = new URLSearchParams({
            client_id: clientId,
            redirect_uri: redirectUri,
            response_type: "code",
            scope: SCOPES,
            state,
            actor: "app",
            prompt: "consent",
          }).toString();
          return url.href;
        }),
      exchange: (code, redirectUri) =>
        grant({
          grant_type: "authorization_code",
          code,
          redirect_uri: redirectUri,
        }),
      refresh: (refreshToken) =>
        grant({
          grant_type: "refresh_token",
          refresh_token: Redacted.value(refreshToken),
        }),
      revoke: (token) =>
        HttpClientRequest.post(`${apiOrigin}/oauth/revoke`).pipe(
          HttpClientRequest.bearerToken(Redacted.value(token)),
          HttpClientRequest.bodyUrlParams({ token: Redacted.value(token) }),
          send,
          Effect.catchAll((error) =>
            Effect.logWarning("Linear token revoke failed").pipe(
              Effect.annotateLogs({ reason: error.reason })
            )
          ),
          Effect.asVoid,
          Effect.withSpan("LinearProvider.revoke")
        ),
      workspace: (token) =>
        Effect.map(
          graphql(token, LINEAR_OPERATIONS.Workspace),
          ({ organization }) => organization
        ),
      teams: (token) =>
        Effect.map(
          graphql(token, LINEAR_OPERATIONS.Teams),
          ({ teams }) => teams.nodes
        ),
      update: (token, issueId, update) =>
        Effect.map(
          graphql(token, LINEAR_OPERATIONS.IssueUpdate, {
            id: issueId,
            input: update,
          }),
          ({ issueUpdate }) => issueUpdate.issue
        ),
      comments: (token, issueId, cursor) =>
        Effect.map(
          graphql(token, LINEAR_OPERATIONS.Comments, {
            id: issueId,
            after: cursor ?? null,
          }),
          ({ issue }) => issue.comments
        ),
      comment: (token, issueId, body, actor) =>
        Effect.map(
          graphql(token, LINEAR_OPERATIONS.CommentCreate, {
            input: { issueId, body, ...creditTo(actor) },
          }),
          ({ commentCreate }) => commentCreate.comment
        ),
      create: (token, input, actor) =>
        Effect.map(
          graphql(token, LINEAR_OPERATIONS.IssueCreate, {
            input: { ...input, ...creditTo(actor) },
          }),
          ({ issueCreate }) => issueCreate.issue
        ),
      views: (token) =>
        Effect.map(
          graphql(token, LINEAR_OPERATIONS.Views),
          ({ customViews }) => customViews.nodes
        ),
      issues: (token, scope, cursor) => {
        const after = cursor ?? null;
        switch (scope._tag) {
          case "View":
            return Effect.map(
              graphql(token, LINEAR_OPERATIONS.ViewIssues, {
                id: scope.viewId,
                after,
              }),
              ({ customView }) => customView.issues
            );
          case "Team":
            return issuesWhere(
              token,
              { team: { id: { eq: scope.teamId } } },
              after
            );
          case "Assignee":
            return issuesWhere(
              token,
              { assignee: { email: { eqIgnoreCase: scope.email } } },
              after
            );
          case "Keys":
            return issuesWhere(token, keysFilter(scope.keys), after, true);
          default:
            return scope satisfies never;
        }
      },
    });
  })
);
