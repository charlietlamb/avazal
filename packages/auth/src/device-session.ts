import type { BetterAuthPlugin } from "better-auth";
import { createAuthMiddleware } from "better-auth/api";

const sessionTokenOf = (returned: unknown) => {
  if (typeof returned !== "object" || returned === null) {
    return null;
  }
  const session = "session" in returned ? returned.session : null;
  return typeof session === "object" &&
    session !== null &&
    "token" in session &&
    typeof session.token === "string"
    ? session.token
    : null;
};

const deviceSessionCookieName = (sessionCookie: string, token: string) =>
  `${sessionCookie}_multi-${token.toLowerCase()}`;

/**
 * multi-session only lists sessions it saw being created. This adds the
 * current session to the device list on `get-session`, so sessions from before
 * the plugin (or minted outside the auth router, like dev sign-in) survive an
 * "Add account".
 */
export const rememberDeviceSession = () =>
  ({
    id: "remember-device-session",
    hooks: {
      after: [
        {
          matcher: (context) => context.path === "/get-session",
          handler: createAuthMiddleware(async (ctx) => {
            const token = ctx.request
              ? sessionTokenOf(ctx.context.returned)
              : null;
            if (!token) {
              return;
            }
            const cookie = ctx.context.authCookies.sessionToken;
            const name = deviceSessionCookieName(cookie.name, token);
            if (await ctx.getSignedCookie(name, ctx.context.secret)) {
              return;
            }
            await ctx.setSignedCookie(
              name,
              token,
              ctx.context.secret,
              cookie.attributes
            );
          }),
        },
      ],
    },
  }) satisfies BetterAuthPlugin;
