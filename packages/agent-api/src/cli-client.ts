import { Config, Data, Effect, Redacted } from "effect";
import { parseJsonOrText } from "./parse-json-or-text";

class MissingKey extends Data.TaggedError("MissingKey")<{
  readonly message: string;
}> {}

export class RequestFailed extends Data.TaggedError("RequestFailed")<{
  readonly status: number;
  readonly body: unknown;
}> {}

export interface CliClientOptions {
  readonly authHeaders: (key: string) => Record<string, string>;
  readonly baseUrl: string;
  readonly bin: string;
  readonly keyEnv: string;
  readonly keyHint: string;
  readonly urlEnv: string;
}

const TRAILING_SLASHES = /\/+$/;

export const makeCliClient = ({
  authHeaders,
  bin,
  keyEnv,
  keyHint,
  baseUrl,
  urlEnv,
}: CliClientOptions) => {
  const config = Config.all({
    url: Config.string(urlEnv).pipe(Config.withDefault(baseUrl)),
    key: Config.redacted(keyEnv),
  });
  return Effect.fn(`${bin}.call`)(function* (
    path: string,
    body: Record<string, unknown>
  ) {
    const { key, url } = yield* config.pipe(
      Effect.orElseFail(
        () => new MissingKey({ message: `Set ${keyEnv} to ${keyHint}.` })
      )
    );
    const response = yield* Effect.tryPromise(() =>
      fetch(new URL(`${url.replace(TRAILING_SLASHES, "")}${path}`), {
        method: "POST",
        headers: {
          ...authHeaders(Redacted.value(key)),
          "content-type": "application/json",
          "user-agent": `${bin}-cli`,
        },
        body: JSON.stringify(body),
      })
    );
    const parsed = parseJsonOrText(
      yield* Effect.tryPromise(() => response.text())
    );
    if (!response.ok) {
      return yield* new RequestFailed({
        status: response.status,
        body: parsed,
      });
    }
    return parsed;
  });
};
