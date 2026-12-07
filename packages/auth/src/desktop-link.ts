import { DESKTOP_RETURN_PATH } from "@avazal/schema/desktop/bridge";
import type { BetterAuthPlugin } from "better-auth";
import {
  APIError,
  createAuthEndpoint,
  sessionMiddleware,
} from "better-auth/api";
import { parseSetCookieHeader, toCookieOptions } from "better-auth/cookies";
import { generateRandomString } from "better-auth/crypto";
import { Option, Schema } from "effect";
import { z } from "zod";

const TICKET_SECONDS = 60;
const TICKET_PREFIX = "desktop-link:";

const ReturnTarget = z.enum(["desktop", "web"]);

const ticketBody = z.object({
  providerId: z.string().optional(),
  scopes: z.array(z.string()).optional(),
  callbackPath: z.string().startsWith("/"),
  errorPath: z.string().startsWith("/"),
  returnTo: ReturnTarget.optional(),
});

const LinkTicket = z.object({
  cookie: z.string(),
  providerId: z.string(),
  scopes: z.array(z.string()).optional(),
  callbackPath: z.string(),
  errorPath: z.string(),
  returnTo: ReturnTarget.optional(),
  returnOrigin: z.string().optional(),
});

type LinkTicketValue = z.infer<typeof LinkTicket>;

const returnUrl = (ticket: LinkTicketValue, appOrigin: string, path: string) =>
  ticket.returnTo === "web"
    ? `${ticket.returnOrigin ?? appOrigin}${path}`
    : `${appOrigin}${DESKTOP_RETURN_PATH}?next=${encodeURIComponent(path)}`;

const hashTicket = async (ticket: string) => {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(ticket)
  );
  return Buffer.from(digest).toString("base64url");
};

const HOPPED = "1";

const reachedOrigin = (
  request: Request,
  baseURL: string,
  known: ReadonlySet<string>
) => {
  const url = new URL(request.url);
  const forwarded = request.headers
    .get("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim();
  url.protocol =
    forwarded === "http" || forwarded === "https"
      ? forwarded
      : new URL(baseURL).protocol;
  return known.has(url.origin) ? url.origin : new URL(baseURL).origin;
};

const decodeStartedLink = Schema.decodeUnknownOption(
  Schema.parseJson(
    Schema.Struct({
      url: Schema.optional(Schema.String),
      message: Schema.optional(Schema.String),
    })
  )
);

const parseJson = Schema.decodeUnknownOption(Schema.parseJson());

const readTicket = (value: string | undefined) => {
  if (value === undefined) {
    return null;
  }
  const parsed = LinkTicket.safeParse(Option.getOrNull(parseJson(value)));
  return parsed.success ? parsed.data : null;
};

export const desktopLink = ({
  linkOrigins = {},
  now,
  providerIds,
  selfOrigins = [],
}: {
  readonly linkOrigins?: Readonly<Record<string, string>>;
  readonly now: () => number;
  readonly providerIds: readonly [string, ...string[]];
  readonly selfOrigins?: readonly string[];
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
          const requestOrigin = ctx.request?.headers.get("origin") ?? undefined;
          const returnOrigin =
            requestOrigin !== undefined &&
            ctx.context.trustedOrigins.includes(requestOrigin)
              ? requestOrigin
              : undefined;
          await ctx.context.internalAdapter.createVerificationValue({
            identifier: `${TICKET_PREFIX}${await hashTicket(ticket)}`,
            value: JSON.stringify({
              ...ctx.body,
              providerId,
              cookie: ctx.request?.headers.get("cookie") ?? "",
              ...(returnOrigin === undefined ? {} : { returnOrigin }),
            } satisfies LinkTicketValue),
            expiresAt: new Date(now() + TICKET_SECONDS * 1000),
          });
          return ctx.json({ ticket });
        }
      ),
      desktopLink: createAuthEndpoint(
        "/desktop/link",
        {
          method: "GET",
          query: z.object({
            hop: z.literal(HOPPED).optional(),
            ticket: z.string().nonempty(),
          }),
        },
        async (ctx) => {
          const identifier = `${TICKET_PREFIX}${await hashTicket(ctx.query.ticket)}`;
          if (ctx.query.hop === undefined) {
            const pending =
              await ctx.context.internalAdapter.findVerificationValue(
                identifier
              );
            const origin =
              linkOrigins[readTicket(pending?.value)?.providerId ?? ""];
            if (origin !== undefined) {
              const next = new URL(`${origin}/api/auth/desktop/link`);
              next.searchParams.set("ticket", ctx.query.ticket);
              next.searchParams.set("hop", HOPPED);
              ctx.setHeader("Location", next.href);
              ctx.setStatus(302);
              return;
            }
          }
          const stored =
            await ctx.context.internalAdapter.consumeVerificationValue(
              identifier
            );
          const ticket = readTicket(stored?.value);
          if (ticket === null) {
            throw new APIError("NOT_FOUND", {
              message: "This link has expired. Start again from Avazal.",
            });
          }
          const { cookie, scopes, callbackPath, errorPath } = ticket;
          const appOrigin = new URL(ctx.context.baseURL).origin;
          const self =
            ctx.request === undefined
              ? ctx.context.baseURL
              : `${reachedOrigin(
                  ctx.request,
                  ctx.context.baseURL,
                  new Set([
                    appOrigin,
                    ...ctx.context.trustedOrigins,
                    ...Object.values(linkOrigins),
                    ...selfOrigins,
                  ])
                )}${new URL(ctx.context.baseURL).pathname}`;
          const response = await fetch(`${self}/oauth2/link`, {
            method: "POST",
            headers: {
              cookie,
              origin: appOrigin,
              "content-type": "application/json",
            },
            body: JSON.stringify({
              providerId: ticket.providerId,
              ...(scopes ? { scopes } : {}),
              callbackURL: returnUrl(ticket, appOrigin, callbackPath),
              errorCallbackURL: returnUrl(ticket, appOrigin, errorPath),
            }),
          });
          const started = Option.getOrNull(
            decodeStartedLink(await response.text())
          );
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
