import { apiError } from "./api-error";
import { CALENDAR_PREFIX } from "./calendar-state";
import { API_PREFIX, type FakeState } from "./fake-state";

const UPLOAD_PREFIX = "/upload";

const failureKey = (pathname: string) => {
  const path = pathname.startsWith(`${UPLOAD_PREFIX}/`)
    ? pathname.slice(UPLOAD_PREFIX.length)
    : pathname;
  const root = [API_PREFIX, CALENDAR_PREFIX].find((prefix) =>
    path.startsWith(prefix)
  );
  return root === undefined ? path : path.slice(root.length);
};

export const injectedFailure = (state: FakeState, pathname: string) => {
  const key = failureKey(pathname);
  const index = state.failures.findIndex((failure) => failure.path === key);
  const failure = index === -1 ? undefined : state.failures.splice(index, 1)[0];
  return failure === undefined
    ? undefined
    : apiError(failure.status, "UNAVAILABLE", "The service is unavailable.");
};
