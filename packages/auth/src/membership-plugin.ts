import type { BetterAuthPlugin } from "better-auth";
import { createAuthMiddleware } from "better-auth/api";
import { Option, Schema } from "effect";
import type { MemberLifecycleShape } from "./member-lifecycle";

const LeftMember = Schema.Struct({
  organizationId: Schema.String,
  userId: Schema.String,
});

const decodeLeftMember = Schema.decodeUnknownOption(LeftMember);

export const membershipPlugin = (lifecycle: MemberLifecycleShape) =>
  ({
    id: "avazal-membership",
    hooks: {
      after: [
        {
          matcher: (context) => context.path === "/organization/leave",
          handler: createAuthMiddleware((ctx) =>
            Option.match(decodeLeftMember(ctx.context.returned), {
              onNone: () => Promise.resolve(),
              onSome: lifecycle.gone,
            })
          ),
        },
      ],
    },
  }) satisfies BetterAuthPlugin;
