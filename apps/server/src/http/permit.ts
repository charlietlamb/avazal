import {
  type OrgPermission,
  permits,
} from "@avazal/schema/access/org-permissions";
import { CurrentMember } from "@avazal/schema/principal";
import { HttpApiError } from "@effect/platform";
import { Effect } from "effect";

export const requirePermission = (wanted: OrgPermission) =>
  Effect.gen(function* () {
    const member = yield* CurrentMember;
    if (!permits(member.role, wanted)) {
      return yield* new HttpApiError.Forbidden();
    }
    return member;
  });
