import type { IncomingMessage } from "node:http";
import { Config, Effect, Schema } from "effect";
import type { Plugin } from "vite";

const API_PATH = /^\/(api|v1|workspace)(\/|$)/;

const Session = Schema.NullOr(
  Schema.Struct({ user: Schema.Struct({ id: Schema.String }) })
);

const loopback = (value: string) => {
  const url = new URL(value);
  return (
    url.protocol === "http:" &&
    (["127.0.0.1", "localhost", "[::1]"].includes(url.hostname) ||
      url.hostname.endsWith(".localhost"))
  );
};

export const previewAuthConfig = Effect.gen(function* () {
  const enabled = yield* Config.boolean("AVAZAL_PREVIEW").pipe(
    Config.withDefault(false)
  );
  if (!enabled) {
    return null;
  }
  const sandbox = yield* Config.boolean("DEV_SANDBOX").pipe(
    Config.withDefault(false)
  );
  const environment = yield* Config.string("NODE_ENV").pipe(
    Config.withDefault("development")
  );
  const server = yield* Config.string("AUTH_SERVER_URL");
  const origin = yield* Config.string("BETTER_AUTH_URL");
  if (
    !(
      sandbox &&
      environment !== "production" &&
      loopback(server) &&
      loopback(origin)
    )
  ) {
    return yield* Effect.fail(
      new Error("Preview auth requires a local development sandbox")
    );
  }
  return { server, origin };
});

export const previewSignIn = (
  request: Pick<IncomingMessage, "method" | "url" | "headers">,
  config: { readonly server: string; readonly origin: string },
  send: (url: URL, init: RequestInit) => Promise<Response> = globalThis.fetch
) =>
  Effect.gen(function* () {
    const path = request.url ?? "/";
    if (
      request.method !== "GET" ||
      !request.headers.accept?.includes("text/html") ||
      !path.startsWith("/") ||
      path.startsWith("//") ||
      path.includes("\\") ||
      API_PATH.test(path)
    ) {
      return null;
    }
    const headers = new Headers({ origin: config.origin });
    if (request.headers.cookie) {
      headers.set("cookie", request.headers.cookie);
      const current = yield* Effect.tryPromise((signal) =>
        send(new URL("/api/auth/get-session", config.server), {
          headers,
          signal,
        })
      );
      if (!current.ok) {
        return yield* Effect.fail(new Error("Preview session check failed"));
      }
      const session = yield* Effect.tryPromise(() => current.json()).pipe(
        Effect.flatMap(Schema.decodeUnknown(Session))
      );
      if (session) {
        return null;
      }
    }
    const signedIn = yield* Effect.tryPromise((signal) =>
      send(new URL("/api/dev/sign-in", config.server), {
        method: "POST",
        headers: { origin: config.origin },
        signal,
      })
    );
    const cookies = signedIn.headers.getSetCookie();
    if (!signedIn.ok || cookies.length === 0) {
      return yield* Effect.fail(
        new Error("Preview test-account sign-in failed")
      );
    }
    return { cookies, location: path };
  }).pipe(Effect.timeout("15 seconds"), Effect.withSpan("Preview.signIn"));

export const previewAuth = (): Plugin => ({
  name: "avazal-preview-auth",
  apply: "serve",
  async configureServer(server) {
    const config = await Effect.runPromise(previewAuthConfig);
    if (!config) {
      return;
    }
    server.middlewares.use((request, response, next) => {
      Effect.runPromise(
        previewSignIn(request, config).pipe(
          Effect.match({
            onFailure: () => {
              response.writeHead(503, {
                "content-type": "text/plain",
                "cache-control": "no-store",
              });
              response.end(
                "Preview sign-in unavailable. Check the sandbox logs."
              );
            },
            onSuccess: (session) => {
              if (!session) {
                next();
                return;
              }
              response.writeHead(302, {
                location: session.location,
                "set-cookie": session.cookies,
                "cache-control": "no-store",
              });
              response.end();
            },
          })
        )
      ).catch(next);
    });
  },
});
