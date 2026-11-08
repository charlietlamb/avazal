import type { FakeState } from "./fake-state";
import { apiError } from "./http/api-error";

const WEB_RISK_TTL_MS = 30 * 60 * 1000;

export const webRiskSearch = (
  state: FakeState,
  request: Request,
  url: URL,
  now: number
) => {
  if (request.headers.get("x-goog-api-key") === null) {
    return apiError(
      403,
      "PERMISSION_DENIED",
      "Method doesn't allow unregistered callers."
    );
  }
  const uri = url.searchParams.get("uri") ?? "";
  return state.unsafeUrls.has(uri)
    ? Response.json({
        threat: {
          threatTypes: ["MALWARE"],
          expireTime: new Date(now + WEB_RISK_TTL_MS).toISOString(),
        },
      })
    : Response.json({});
};
