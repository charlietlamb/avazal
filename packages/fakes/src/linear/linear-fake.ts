import { Context, Effect, Layer } from "effect";
import { fakeRuntime, serveFake } from "../server/fake-server";
import {
  FAKE_LINEAR_USERS,
  type FakeLinearIssueInput,
  type LinearFakeState,
  makeLinearFakeState,
} from "./linear-fake-state";

interface LinearFakeShape {
  readonly addIssue: (input: FakeLinearIssueInput) => {
    id: string;
    identifier: string;
  };
  readonly baseUrl: string;
  readonly clientId: string;
  readonly clientSecret: string;
  readonly grantCode: () => string;
  readonly grantToken: () => string;
  readonly revokeAll: () => void;
  readonly workspace: LinearFakeState["workspace"];
}

export class LinearFake extends Context.Tag("@avazal/fakes/linear/LinearFake")<
  LinearFake,
  LinearFakeShape
>() {}

export interface LinearFakeOptions {
  readonly expiresIn?: number;
  readonly port?: number;
}

const PAGE = 50;
const CLIENT_ID = "fake-linear-client";
const CLIENT_SECRET = "fake-linear-secret";

const graphqlError = (code: string, status = 400) =>
  Response.json(
    {
      data: null,
      errors: [
        {
          message: code,
          extensions: { code, userError: code === "INPUT_ERROR" },
        },
      ],
    },
    { status }
  );

const wire = ({ number: _number, ...node }: Record<string, unknown>) => node;

const page = (all: readonly Record<string, unknown>[], after: unknown) => {
  const start = typeof after === "string" ? Number(after) : 0;
  const end = start + PAGE;
  return {
    nodes: all.slice(start, end).map(wire),
    pageInfo: {
      hasNextPage: end < all.length,
      endCursor: all.length > end ? String(end) : null,
    },
  };
};

export const makeLinearFake = (options: LinearFakeOptions = {}) =>
  Effect.gen(function* () {
    const { now } = yield* fakeRuntime;
    const state = makeLinearFakeState(now);
    const codes = new Set<string>();
    const access = new Set<string>();
    const refresh = new Set<string>();
    let issued = 0;
    const next = (kind: string) => `fake-linear-${kind}-${++issued}`;
    const grantToken = () => {
      const token = next("access");
      access.add(token);
      return token;
    };
    const grantCode = () => {
      const code = next("code");
      codes.add(code);
      return code;
    };

    const operations: Readonly<
      Record<string, (variables: Record<string, unknown>) => unknown>
    > = {
      Viewer: () => ({
        viewer: FAKE_LINEAR_USERS.alice,
        organization: state.workspace,
        teams: {
          nodes: state.teams().map(({ id, key, name }) => ({
            id,
            key,
            name,
            issueCount: state.issues({}).length,
          })),
        },
      }),
      Workspace: () => ({ organization: state.workspace }),
      Teams: () => ({ teams: { nodes: state.teams() } }),
      Views: () => ({ customViews: { nodes: state.views() } }),
      Issues: ({ filter, after }) => ({
        issues: page(state.issues(filter), after),
      }),
      ViewIssues: ({ id, after }) => {
        const filter = state.viewFilter(id);
        return filter === undefined
          ? undefined
          : { customView: { issues: page(state.issues(filter), after) } };
      },
      Comments: ({ id, after }) => {
        const comments = state.comments(id);
        return comments === undefined
          ? undefined
          : { issue: { comments: page(comments, after) } };
      },
      IssueUpdate: ({ id, input }) => {
        const updated = state.update(
          id,
          (input ?? {}) as Record<string, unknown>
        );
        return typeof updated === "string"
          ? undefined
          : { issueUpdate: { success: true, issue: wire(updated) } };
      },
      IssueCreate: ({ input }) => {
        const created = state.create((input ?? {}) as Record<string, unknown>);
        return typeof created === "string"
          ? undefined
          : { issueCreate: { success: true, issue: wire(created) } };
      },
      CommentCreate: ({ input }) => {
        const { issueId, body, createAsUser, displayIconUrl } = (input ??
          {}) as Record<string, string | undefined>;
        const comment = state.addComment(
          issueId,
          body ?? "",
          createAsUser,
          displayIconUrl
        );
        return comment === undefined
          ? undefined
          : { commentCreate: { success: true, comment } };
      },
    };

    const graphql = async (request: Request) => {
      const token = request.headers
        .get("authorization")
        ?.replace("Bearer ", "");
      if (token === undefined || !access.has(token)) {
        return graphqlError("AUTHENTICATION_ERROR");
      }
      const body = (await request.json()) as {
        operationName?: string;
        variables?: Record<string, unknown>;
      };
      const run = operations[body.operationName ?? "Viewer"];
      const data = run?.(body.variables ?? {});
      return data === undefined
        ? graphqlError("INPUT_ERROR")
        : Response.json({ data });
    };

    const oauthToken = async (request: Request) => {
      const form = new URLSearchParams(await request.text());
      const grant =
        form.get("grant_type") === "refresh_token"
          ? { used: refresh, value: form.get("refresh_token") }
          : { used: codes, value: form.get("code") };
      if (
        form.get("client_id") !== CLIENT_ID ||
        form.get("client_secret") !== CLIENT_SECRET ||
        grant.value === null ||
        !grant.used.delete(grant.value)
      ) {
        return Response.json({ error: "invalid_grant" }, { status: 400 });
      }
      const refreshToken = next("refresh");
      refresh.add(refreshToken);
      return Response.json({
        access_token: grantToken(),
        refresh_token: refreshToken,
        token_type: "Bearer",
        expires_in: options.expiresIn ?? 86_399,
        scope: "read,write,issues:create,comments:create",
      });
    };

    const authorize = (url: URL) => {
      const back = new URL(url.searchParams.get("redirect_uri") ?? "");
      back.searchParams.set("code", grantCode());
      back.searchParams.set("state", url.searchParams.get("state") ?? "");
      return Response.redirect(back.href, 302);
    };

    const { baseUrl } = yield* serveFake({
      port: options.port ?? 0,
      fetch: async (request) => {
        const url = new URL(request.url);
        switch (`${request.method} ${url.pathname}`) {
          case "POST /graphql":
            return await graphql(request);
          case "POST /oauth/token":
            return await oauthToken(request);
          case "POST /oauth/revoke":
            access.delete(
              new URLSearchParams(await request.text()).get("token") ?? ""
            );
            return new Response(null, { status: 200 });
          case "GET /oauth/authorize":
            return authorize(url);
          default:
            return new Response("Not found", { status: 404 });
        }
      },
    });

    return LinearFake.of({
      baseUrl,
      clientId: CLIENT_ID,
      clientSecret: CLIENT_SECRET,
      workspace: state.workspace,
      addIssue: state.addIssue,
      grantToken,
      grantCode,
      revokeAll: () => {
        access.clear();
        refresh.clear();
      },
    });
  });

export const LinearFakeLive = Layer.scoped(LinearFake, makeLinearFake());
