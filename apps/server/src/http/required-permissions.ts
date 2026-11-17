import {
  type OrganizationRole,
  type OrgPermission,
  permits,
  RequiredPermission,
} from "@avazal/schema/access/org-permissions";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { Authentication } from "@avazal/schema/principal";
import { HttpApi, HttpApiError, HttpRouter } from "@effect/platform";
import { Context, Effect, Option } from "effect";

const permissions = new Map<string, OrgPermission>();

HttpApi.reflect(AvazalApi, {
  onGroup: () => undefined,
  onEndpoint: ({ endpoint, middleware, mergedAnnotations }) => {
    const wanted = Context.getOption(mergedAnnotations, RequiredPermission);
    if (
      [...middleware].some((tag) => tag.key === Authentication.key) &&
      Option.isSome(wanted)
    ) {
      permissions.set(`${endpoint.method} ${endpoint.path}`, wanted.value);
    }
  },
});

export const REQUIRED_PERMISSIONS: ReadonlyMap<string, OrgPermission> =
  permissions;

export const authorizeRoute = (role: OrganizationRole) =>
  Effect.gen(function* () {
    const { route } = yield* HttpRouter.RouteContext;
    const wanted = REQUIRED_PERMISSIONS.get(`${route.method} ${route.path}`);
    if (wanted !== undefined && !permits(role, wanted)) {
      return yield* new HttpApiError.Forbidden();
    }
  });
