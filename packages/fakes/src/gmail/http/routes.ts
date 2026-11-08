import { bearerOf } from "../auth/consent";
import { identityRoute } from "../auth/identity";
import { handleCalendar, isCalendarPath } from "../calendar/calendar-routes";
import { injectedFailure } from "../failures";
import { API_PREFIX, type FakeState } from "../fake-state";
import { batchResponse } from "../mail/batch";
import { uploadSend } from "../mail/upload";
import { handlePostmaster } from "../postmaster";
import { webRiskSearch } from "../web-risk";
import { apiError, notFound } from "./api-error";
import { routeApi } from "./gmail-routes";
import { authorized, guarded } from "./guard";
import { logRequest } from "./request-log";

const UPLOAD_SEND_PATH = "/upload/gmail/v1/users/me/messages/send";

type Run = (
  state: FakeState,
  request: Request,
  url: URL,
  now: number
) => Promise<Response>;

interface ApiRoute {
  readonly matches: (url: URL, request: Request) => boolean;
  readonly run: Run;
}

const postmaster: Run = (state, request, url) =>
  handlePostmaster(
    state.postmaster,
    authorized(state, request)
      ? state.consent.tokens.get(bearerOf(request) ?? "")
      : undefined,
    request,
    url
  );

const upload: Run = (state, request, url, now) =>
  url.searchParams.get("uploadType") === "multipart"
    ? guarded(state, request, now, () => uploadSend(state, request, now))
    : Promise.resolve(
        apiError(400, "INVALID_ARGUMENT", "Expected uploadType=multipart")
      );

const API_ROUTES: readonly ApiRoute[] = [
  {
    matches: (url) => url.pathname.startsWith("/v2/domains"),
    run: postmaster,
  },
  {
    matches: (url, request) =>
      url.pathname === "/v1/uris:search" && request.method === "GET",
    run: (state, request, url, now) =>
      Promise.resolve(webRiskSearch(state, request, url, now)),
  },
  {
    matches: (url, request) =>
      url.pathname === UPLOAD_SEND_PATH && request.method === "POST",
    run: upload,
  },
  {
    matches: (url) => isCalendarPath(url.pathname),
    run: (state, request, url, now) =>
      guarded(state, request, now, async () =>
        handleCalendar(state.calendar, request, url, now)
      ),
  },
  {
    matches: (url) => url.pathname.startsWith(API_PREFIX),
    run: (state, request, url, now) =>
      guarded(state, request, now, () => routeApi(state, request, url, now)),
  },
];

export const handle = (state: FakeState, request: Request, now: number) => {
  const url = new URL(request.url);
  const identity = identityRoute(state, request, url, now);
  if (identity) {
    return identity;
  }
  if (url.pathname === "/batch/gmail/v1" && request.method === "POST") {
    return guarded(state, request, now, () =>
      batchResponse(state, request, now)
    );
  }
  const route = API_ROUTES.find((candidate) => candidate.matches(url, request));
  if (route === undefined) {
    return Promise.resolve(notFound());
  }
  logRequest(state, request.method, url);
  const failure = injectedFailure(state, url.pathname);
  return failure === undefined
    ? route.run(state, request, url, now)
    : Promise.resolve(failure);
};
