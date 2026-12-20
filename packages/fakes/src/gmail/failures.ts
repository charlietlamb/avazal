import { takeFirst } from "../server/failure-queue";
import { CALENDAR_PREFIX } from "./calendar/calendar-state";
import { API_PREFIX, type FakeState } from "./fake-state";
import { apiError } from "./http/api-error";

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
  const failure = takeFirst(state.failures, (entry) => entry.path === key);
  return failure === undefined
    ? undefined
    : apiError(
        failure.status,
        "UNAVAILABLE",
        "Injected failure.",
        failure.reason
      );
};
