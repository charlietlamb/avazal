import { describe, expect, test } from "bun:test";
import {
  AnyMember,
  type OrganizationRole,
  RequiredPermission,
} from "@avazal/schema/access/org-permissions";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { Authentication } from "@avazal/schema/principal";
import { CalendarAccess, GmailAccess } from "@avazal/schema/workspace-features";
import {
  HttpApi,
  HttpRouter,
  HttpServerRequest,
  HttpServerResponse,
} from "@effect/platform";
import { Context, Effect, Option } from "effect";
import {
  authorizeRoute,
  REQUIRED_PERMISSIONS,
} from "../../src/http/required-permissions";

const expected = [
  "POST /v1/chat/workspaces/:workspaceId/reimport",
  "GET /v1/chat/workspaces/:workspaceId/import",
  "PUT /v1/chat/workspaces/:workspaceId/import",
  "PUT /v1/chat/workspaces/:workspaceId/import/:conversationId",
  "GET /v1/billing",
  "PUT /v1/org/settings/auto-join",
  "POST /v1/org/brand/refresh",
];

const status = (key: string, role: OrganizationRole) => {
  const [method, path] = key.split(" ") as [
    "GET" | "POST" | "PUT" | "DELETE",
    `/${string}`,
  ];
  const app = HttpRouter.empty.pipe(
    HttpRouter.route(method)(
      path,
      authorizeRoute(role).pipe(
        Effect.as(HttpServerResponse.empty({ status: 204 })),
        Effect.catchTag("Forbidden", () =>
          Effect.succeed(HttpServerResponse.empty({ status: 403 }))
        )
      )
    )
  );
  const concretePath = path
    .replace(":workspaceId", "workspace-example")
    .replace(":conversationId", "conversation-example");
  return Effect.runPromise(
    app.pipe(
      Effect.provideService(
        HttpServerRequest.HttpServerRequest,
        HttpServerRequest.fromWeb(
          new Request(`http://localhost${concretePath}?test=1`, { method })
        )
      ),
      Effect.scoped,
      Effect.map((response) => response.status)
    )
  );
};

describe("authenticated endpoint permissions", () => {
  test("every mutating authenticated endpoint has an explicit policy", () => {
    const missing: string[] = [];
    HttpApi.reflect(AvazalApi, {
      onGroup: () => undefined,
      onEndpoint: ({ endpoint, middleware, mergedAnnotations }) => {
        if (
          endpoint.method !== "GET" &&
          [...middleware].some((tag) =>
            [Authentication.key, GmailAccess.key, CalendarAccess.key].includes(
              tag.key
            )
          ) &&
          Option.isNone(
            Context.getOption(mergedAnnotations, RequiredPermission)
          ) &&
          Option.isNone(Context.getOption(mergedAnnotations, AnyMember))
        ) {
          missing.push(`${endpoint.method} ${endpoint.path}`);
        }
      },
    });
    expect(missing).toEqual([]);
  });

  test("the reflected policy gates exactly the intended routes", () => {
    expect([...REQUIRED_PERMISSIONS.keys()].sort()).toEqual(expected.sort());
  });

  for (const key of expected) {
    test(`${key} rejects members and accepts admins and owners`, async () => {
      expect(await status(key, "member")).toBe(403);
      expect(await status(key, "admin")).toBe(204);
      expect(await status(key, "owner")).toBe(204);
    });
  }

  test("member routes remain open, including history and own-account disconnect", async () => {
    for (const key of [
      "PUT /v1/chat/workspaces/:workspaceId/history",
      "DELETE /v1/chat/accounts/:accountId",
      "GET /v1/chat/workspaces",
      "GET /v1/chat/providers",
      "GET /v1/access",
    ]) {
      expect(await status(key, "member")).toBe(204);
    }
  });
});
