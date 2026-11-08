import { bearerOf } from "../auth/consent";
import type { FakeState } from "../fake-state";
import { apiError } from "./api-error";

export const authorized = (state: FakeState, request: Request) => {
  const token = bearerOf(request);
  return !state.revoked && token !== undefined && state.accessTokens.has(token);
};

export const guarded = (
  state: FakeState,
  request: Request,
  now: number,
  run: () => Promise<Response>
) => {
  if (!authorized(state, request)) {
    return Promise.resolve(
      apiError(
        401,
        "UNAUTHENTICATED",
        "Request had invalid authentication credentials."
      )
    );
  }
  if (state.rateLimitedUntil !== undefined && now < state.rateLimitedUntil) {
    const retryAt = new Date(state.rateLimitedUntil).toISOString();
    return Promise.resolve(
      apiError(
        429,
        "RESOURCE_EXHAUSTED",
        `User-rate limit exceeded.  Retry after ${retryAt}`
      )
    );
  }
  return run();
};
