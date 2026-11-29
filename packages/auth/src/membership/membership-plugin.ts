import type { BetterAuthPlugin } from "better-auth";
import { createAuthMiddleware, getSessionFromCtx } from "better-auth/api";
import { Option, Schema } from "effect";
import type { MemberLifecycleShape } from "./member-lifecycle";

const LeftMember = Schema.Struct({
  organizationId: Schema.String,
  userId: Schema.String,
});

const decodeLeftMember = Schema.decodeUnknownOption(LeftMember);
const decodeLeaving = Schema.decodeUnknownOption(
  Schema.Struct({ organizationId: Schema.String })
);

export const membershipPlugin = (lifecycle: MemberLifecycleShape) =>
  ({
    id: "avazal-membership",
    hooks: {
      before: [
        {
          matcher: (context) => context.path === "/organization/leave",
          handler: createAuthMiddleware(async (ctx) => {
            const session = await getSessionFromCtx(ctx);
            const leaving = decodeLeaving(ctx.body);
            if (session === null || Option.isNone(leaving)) {
              return;
            }
            await lifecycle.leaving(
              { ...leaving.value, userId: session.user.id },
              null
            );
          }),
        },
      ],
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
