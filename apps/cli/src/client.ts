import { API_KEY_ENV } from "@avazal/schema/public/endpoints";
import { Data, Effect, Redacted } from "effect";
import { CliConfig } from "./cli-config";

class MissingKey extends Data.TaggedError("MissingKey")<{
  readonly message: string;
}> {}

export class RequestFailed extends Data.TaggedError("RequestFailed")<{
  readonly status: number;
  readonly body: unknown;
}> {}

const parse = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
};

export const callOperation = Effect.fn("cli.call")(function* (
  path: string,
  body: Record<string, unknown>
) {
  const { key, url } = yield* CliConfig.pipe(
    Effect.orElseFail(
      () =>
        new MissingKey({
          message: `Set ${API_KEY_ENV} to a key from Settings → API keys in Avazal.`,
        })
    )
  );
  const response = yield* Effect.tryPromise(() =>
    fetch(new URL(path, url), {
      method: "POST",
      headers: {
        authorization: `Bearer ${Redacted.value(key)}`,
        "content-type": "application/json",
        "user-agent": "avazal-cli",
      },
      body: JSON.stringify(body),
    })
  );
  const parsed = parse(yield* Effect.tryPromise(() => response.text()));
  if (!response.ok) {
    return yield* new RequestFailed({ status: response.status, body: parsed });
  }
  return parsed;
});
