import type { ApiResult } from "../../protocol";

export type SlackReset = "signed_out" | "account_removed";

const SIGN_OUT_PATHS: ReadonlySet<string> = new Set([
  "/api/auth/sign-out",
  "/api/auth/multi-session/revoke",
]);
const CHAT_ACCOUNT_PATH = /^\/v1\/chat\/accounts\/[^/]+$/;

export const slackResetFor = (result: ApiResult): SlackReset | null => {
  if (!result.ok) {
    return null;
  }
  const method = result.method.toUpperCase();
  if (method === "POST" && SIGN_OUT_PATHS.has(result.pathname)) {
    return "signed_out";
  }
  if (method === "DELETE" && CHAT_ACCOUNT_PATH.test(result.pathname)) {
    return "account_removed";
  }
  return null;
};
