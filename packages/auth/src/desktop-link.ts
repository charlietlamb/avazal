import { DESKTOP_RETURN_PATH } from "@avazal/schema/desktop-bridge";
import type { BetterAuthPlugin } from "better-auth";
import {
  APIError,
  createAuthEndpoint,
  sessionMiddleware,
} from "better-auth/api";
import { parseSetCookieHeader, toCookieOptions } from "better-auth/cookies";
import { generateRandomString } from "better-auth/crypto";
import { z } from "zod";

const TICKET_SECONDS = 60;
const TICKET_PREFIX = "desktop-link:";

const returnTo = (path: string) =>
  `${DESKTOP_RETURN_PATH}?next=${encodeURIComponent(path)}`;

const ticketBody = z.object({
  providerId: z.string().optional(),
  scopes: z.array(z.string()).optional(),
  callbackPath: z.string().startsWith("/"),
  errorPath: z.string().startsWith("/"),
});

const LinkTicket = z.object({
  cookie: z.string(),
  providerId: z.string(),
  scopes: z.array(z.string()).optional(),
  callbackPath: z.string(),
  errorPath: z.string(),
});

const hashTicket = async (ticket: string) => {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(ticket)
  );
  return Buffer.from(digest).toString("base64url");
};

export const desktopLink = ({
  providerIds,
}: {
  readonly providerIds: readonly [string, ...string[]];
}) =>
  ({
    id: "desktop-link",
    endpoints: {
      desktopLinkTicket: createAuthEndpoint(
        "/desktop/link-ticket",
        { method: "POST", body: ticketBody, use: [sessionMiddleware] },
        async (ctx) => {
          const providerId = ctx.body.providerId ?? providerIds[0];
          if (!providerIds.includes(providerId)) {
            throw new APIError("BAD_REQUEST", {
              message: "This account type can't be linked from Avazal.",
            });
          }
          const ticket = generateRandomString(32, "a-z", "A-Z", "0-9");
          await ctx.context.internalAdapter.createVerificationValue({
            identifier: `${TICKET_PREFIX}${await hashTicket(ticket)}`,
            value: JSON.stringify({
              ...ctx.body,
              providerId,
              cookie: ctx.request?.headers.get("cookie") ?? "",
            } satisfies z.infer<typeof LinkTicket>),
            expiresAt: new Date(Date.now() + TICKET_SECONDS * 1000),
          });
          return ctx.json({ ticket });
        }
      ),
      desktopLink: createAuthEndpoint(
        "/desktop/link",
        { method: "GET", query: z.object({ ticket: z.string().nonempty() }) },
        async (ctx) => {
          const stored =
            await ctx.context.internalAdapter.consumeVerificationValue(
              `${TICKET_PREFIX}${await hashTicket(ctx.query.ticket)}`
            );
          const ticket = stored
            ? LinkTicket.safeParse(JSON.parse(stored.value))
            : null;
          if (!ticket?.success) {
            throw new APIError("NOT_FOUND", {
              message: "This link has expired. Start again from Avazal.",
            });
          }
          const { cookie, scopes, callbackPath, errorPath } = ticket.data;
          const response = await fetch(`${ctx.context.baseURL}/oauth2/link`, {
            method: "POST",
            headers: {
              cookie,
              origin: new URL(ctx.context.baseURL).origin,
              "content-type": "application/json",
            },
            body: JSON.stringify({
              providerId: ticket.data.providerId,
              ...(scopes ? { scopes } : {}),
              callbackURL: returnTo(callbackPath),
              errorCallbackURL: returnTo(errorPath),
            }),
          });
          const started = (await response.json().catch(() => null)) as {
            url?: string;
            message?: string;
          } | null;
          if (!(response.ok && started?.url)) {
            throw new APIError("BAD_REQUEST", {
              message: started?.message ?? "Could not start linking.",
            });
          }
          for (const header of response.headers.getSetCookie()) {
            parseSetCookieHeader(header).forEach((attributes, name) => {
              ctx.setCookie(
                name,
                attributes.value,
                toCookieOptions(attributes)
              );
            });
          }
          ctx.setHeader("Location", started.url);
          ctx.setStatus(302);
        }
      ),
    },
  }) satisfies BetterAuthPlugin;
