import type { AuthInstance } from "@avazal/auth";
import {
  CONNECT_RESULT_PATH,
  type ConnectFailure,
} from "@avazal/schema/errors";
import { Option, Schema } from "effect";

const OAUTH_CALLBACK_PREFIX = "/api/auth/oauth2/callback/";
const UNKNOWN_FAILURE: ConnectFailure = "mailbox_not_created";

const decodeFailureCode = Schema.decodeUnknownOption(
  Schema.parseJson(Schema.Struct({ code: Schema.String }))
);

const connectFailed = async (response: Response) => {
  const code = Option.match(decodeFailureCode(await response.text()), {
    onNone: () => UNKNOWN_FAILURE,
    onSome: (body) => body.code.toLowerCase(),
  });
  return new Response(null, {
    status: 302,
    headers: {
      location: `${CONNECT_RESULT_PATH}?${new URLSearchParams({ error: code })}`,
    },
  });
};

export const handleAuth = async (
  request: Request,
  auth: Pick<AuthInstance, "handler">
) => {
  const response = await auth.handler(request);
  const isCallback = new URL(request.url).pathname.startsWith(
    OAUTH_CALLBACK_PREFIX
  );
  return isCallback && response.status >= 400
    ? connectFailed(response)
    : response;
};
