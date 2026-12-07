import type { AuthInstance } from "@avazal/auth";
import {
  type ConnectFailure,
  connectResultPath,
  SIGN_IN_RESULT_PATH,
} from "@avazal/schema/errors";
import { Option, Schema } from "effect";

const OAUTH_CALLBACK_PREFIX = "/api/auth/oauth2/callback/";
const UNKNOWN_FAILURE: ConnectFailure = "setup_failed";

const decodeFailureCode = Schema.decodeUnknownOption(
  Schema.parseJson(Schema.Struct({ code: Schema.String }))
);

const decodeThrownCode = Schema.decodeUnknownOption(
  Schema.Struct({ body: Schema.Struct({ code: Schema.String }) })
);

const failedAt = (errorUrl: string, code: string) => {
  const [path, query = ""] = errorUrl.split("?");
  const params = new URLSearchParams(query);
  params.set("error", code);
  return new Response(null, {
    status: 302,
    headers: { location: `${path}?${params}` },
  });
};

const responseCode = async (response: Response) =>
  Option.match(decodeFailureCode(await response.text()), {
    onNone: () => UNKNOWN_FAILURE,
    onSome: (body) => body.code.toLowerCase(),
  });

const thrownCode = (error: unknown) =>
  Option.match(decodeThrownCode(error), {
    onNone: () => UNKNOWN_FAILURE,
    onSome: ({ body }) => body.code.toLowerCase(),
  });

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

const linkErrorUrl = async (url: URL, errorUrlOf: ErrorUrlOf) => {
  const state = url.searchParams.get("state");
  return state ? await errorUrlOf(state) : undefined;
};

export const handleAuth = async (
  request: Request,
  auth: Pick<AuthInstance, "handler">,
  errorUrlOf: ErrorUrlOf = async () => undefined
) => {
  const url = new URL(request.url);
  if (!url.pathname.startsWith(OAUTH_CALLBACK_PREFIX)) {
    return auth.handler(request);
  }
  const providerId = url.pathname.slice(OAUTH_CALLBACK_PREFIX.length);
  const errorUrl = await linkErrorUrl(url, errorUrlOf);
  const refused = url.searchParams.get("error");
  if (refused && errorUrl !== undefined) {
    return failedAt(errorUrl, refused);
  }
  const failed = (code: string) =>
    failedAt(errorUrl ?? connectResultPath(providerId), code);
  const outcome = await auth.handler(request).then(
    (response) => ({ response }),
    (error: unknown) => ({ error })
  );
  if ("error" in outcome) {
    return failed(thrownCode(outcome.error));
  }
  if (outcome.response.status >= 400) {
    return failed(await responseCode(outcome.response));
  }
  const misrouted = signInFailureCode(outcome.response);
  return misrouted === undefined ? outcome.response : failed(misrouted);
};
