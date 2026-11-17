import type { AuthInstance } from "@avazal/auth";
import {
  type ConnectFailure,
  connectResultPath,
  SIGN_IN_RESULT_PATH,
} from "@avazal/schema/errors";
import { Option, Schema } from "effect";

const OAUTH_CALLBACK_PREFIX = "/api/auth/callback/";
const LEGACY_CALLBACK_PREFIX = "/api/auth/oauth2/callback/";
const UNKNOWN_FAILURE: ConnectFailure = "setup_failed";

const decodeFailureCode = Schema.decodeUnknownOption(
  Schema.parseJson(Schema.Struct({ code: Schema.String }))
);

const decodeThrownCode = Schema.decodeUnknownOption(
  Schema.Struct({ body: Schema.Struct({ code: Schema.String }) })
);

const failedAt = (providerId: string, code: string) =>
  new Response(null, {
    status: 302,
    headers: {
      location: `${connectResultPath(providerId)}?${new URLSearchParams({ error: code })}`,
    },
  });

const connectFailed = async (providerId: string, response: Response) =>
  failedAt(
    providerId,
    Option.match(decodeFailureCode(await response.text()), {
      onNone: () => UNKNOWN_FAILURE,
      onSome: (body) => body.code.toLowerCase(),
    })
  );

const thrownFailure = (providerId: string, error: unknown) =>
  failedAt(
    providerId,
    Option.match(decodeThrownCode(error), {
      onNone: () => UNKNOWN_FAILURE,
      onSome: ({ body }) => body.code.toLowerCase(),
    })
  );

const signInFailureCode = (response: Response) => {
  const location = response.headers.get("location");
  if (!(location && response.status >= 300 && response.status < 400)) {
    return;
  }
  const target = new URL(location, "http://localhost");
  return target.pathname === SIGN_IN_RESULT_PATH
    ? (target.searchParams.get("error") ?? undefined)
    : undefined;
};

export type ErrorUrlOf = (state: string) => Promise<string | undefined>;

const consentRefused = async (url: URL, errorUrlOf: ErrorUrlOf) => {
  const code = url.searchParams.get("error");
  const state = url.searchParams.get("state");
  if (!(code && state)) {
    return;
  }
  const errorUrl = await errorUrlOf(state);
  if (errorUrl === undefined) {
    return;
  }
  const [path, query = ""] = errorUrl.split("?");
  const params = new URLSearchParams(query);
  params.set("error", code);
  return new Response(null, {
    status: 302,
    headers: { location: `${path}?${params}` },
  });
};

export const handleAuth = async (
  request: Request,
  auth: Pick<AuthInstance, "handler">,
  errorUrlOf: ErrorUrlOf = async () => undefined
) => {
  const url = new URL(request.url);
  if (url.pathname.startsWith(LEGACY_CALLBACK_PREFIX)) {
    url.pathname = url.pathname.replace(
      LEGACY_CALLBACK_PREFIX,
      OAUTH_CALLBACK_PREFIX
    );
  }
  if (!url.pathname.startsWith(OAUTH_CALLBACK_PREFIX)) {
    return auth.handler(request);
  }
  const providerId = url.pathname.slice(OAUTH_CALLBACK_PREFIX.length);
  const refused = await consentRefused(url, errorUrlOf);
  if (refused) {
    return refused;
  }
  const outcome = await auth.handler(new Request(url, request)).then(
    (response) => ({ response }),
    (error: unknown) => ({ error })
  );
  if ("error" in outcome) {
    return thrownFailure(providerId, outcome.error);
  }
  if (outcome.response.status >= 400) {
    return connectFailed(providerId, outcome.response);
  }
  const misrouted = signInFailureCode(outcome.response);
  return misrouted === undefined
    ? outcome.response
    : failedAt(providerId, misrouted);
};
