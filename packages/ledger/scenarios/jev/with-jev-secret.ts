import { Config, Data, Effect, Redacted, Schema } from "effect";
import { SCENARIO_JEV_MODEL } from "./pricing";

const INFISICAL_API = "https://app.infisical.com/api";
const CLIENT_ID = "INFISICAL_E2E_CLIENT_ID";
const CLIENT_SECRET = "INFISICAL_E2E_CLIENT_SECRET";
const PROJECT_ID = "INFISICAL_E2E_PROJECT_ID";
const API_KEY = "TYPESAFE_API_KEY";

const Login = Schema.Struct({ accessToken: Schema.NonEmptyString });
const Secrets = Schema.Struct({
  secrets: Schema.Array(
    Schema.Struct({ secretKey: Schema.String, secretValue: Schema.String })
  ),
});

class SecretLauncherError extends Data.TaggedError("SecretLauncherError")<{
  readonly message: string;
}> {}

const readJson = (url: string | URL, init: RequestInit, operation: string) =>
  Effect.tryPromise({
    try: async (signal) => {
      const response = await fetch(url, { ...init, signal, redirect: "error" });
      if (!response.ok) {
        return { status: response.status };
      }
      return { body: (await response.json()) as unknown };
    },
    catch: () => new SecretLauncherError({ message: `${operation} failed` }),
  }).pipe(
    Effect.timeoutFail({
      duration: "15 seconds",
      onTimeout: () =>
        new SecretLauncherError({ message: `${operation} timed out` }),
    }),
    Effect.flatMap((response) =>
      "body" in response
        ? Effect.succeed(response.body)
        : Effect.fail(
            new SecretLauncherError({
              message: `${operation} returned HTTP ${response.status}`,
            })
          )
    )
  );

const loadSecret = Effect.gen(function* () {
  const { clientId, clientSecret, workspaceId } = yield* Config.all({
    clientId: Config.redacted(CLIENT_ID),
    clientSecret: Config.redacted(CLIENT_SECRET),
    workspaceId: Config.string(PROJECT_ID),
  }).pipe(
    Effect.mapError(
      () =>
        new SecretLauncherError({ message: "Infisical e2e identity missing" })
    )
  );
  const login = yield* readJson(
    `${INFISICAL_API}/v1/auth/universal-auth/login`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        clientId: Redacted.value(clientId),
        clientSecret: Redacted.value(clientSecret),
      }),
    },
    "Infisical universal auth"
  );
  const { accessToken } = yield* Schema.decodeUnknown(Login)(login).pipe(
    Effect.mapError(
      () =>
        new SecretLauncherError({ message: "Infisical login response invalid" })
    )
  );
  const url = new URL(`${INFISICAL_API}/v3/secrets/raw`);
  url.search = new URLSearchParams({
    workspaceId,
    environment: "dev",
    secretPath: "/ai",
    recursive: "true",
  }).toString();
  const result = yield* readJson(
    url,
    { headers: { Authorization: `Bearer ${accessToken}` } },
    "Infisical dev /ai recursive read"
  );
  const { secrets } = yield* Schema.decodeUnknown(Secrets)(result).pipe(
    Effect.mapError(
      () =>
        new SecretLauncherError({
          message: "Infisical secrets response invalid",
        })
    )
  );
  const matches = secrets.filter(({ secretKey }) => secretKey === API_KEY);
  const key = matches[0]?.secretValue;
  if (matches.length !== 1 || !key?.trim()) {
    return yield* new SecretLauncherError({
      message: `Infisical dev /ai must contain exactly one nonempty ${API_KEY}`,
    });
  }
  return Redacted.make(key);
});

const args = process.argv.slice(2);
const argv = args[0] === "--" ? args.slice(1) : args;
const run = Effect.gen(function* () {
  if (argv.length === 0) {
    return yield* new SecretLauncherError({
      message: "Usage: with-jev-secret.ts -- <command> [args...]",
    });
  }
  const key = yield* loadSecret;
  const env = { ...process.env };
  for (const name of [
    CLIENT_ID,
    CLIENT_SECRET,
    PROJECT_ID,
    "INFISICAL_E2E_TOKEN",
    "INFISICAL_TOKEN",
    "INFISICAL_UNIVERSAL_AUTH_ACCESS_TOKEN",
    "TYPESAFE_API_URL",
  ]) {
    delete env[name];
  }
  return yield* Effect.tryPromise({
    try: () =>
      Bun.spawn(argv, {
        stdin: "inherit",
        stdout: "inherit",
        stderr: "inherit",
        env: {
          ...env,
          [API_KEY]: Redacted.value(key),
          JEV_MODEL: SCENARIO_JEV_MODEL,
        },
      }).exited,
    catch: () => new SecretLauncherError({ message: "Could not run command" }),
  });
});

process.exitCode = await Effect.runPromise(
  run.pipe(
    Effect.catchAll(({ message }) =>
      Effect.sync(() => {
        process.stderr.write(`${message}\n`);
        return 1;
      })
    )
  )
);
