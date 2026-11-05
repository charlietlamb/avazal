import { apiError, notFound } from "./api-error";
import { batchResponse } from "./batch";
import { handleCalendar, isCalendarPath } from "./calendar-routes";
import { bearerOf } from "./consent";
import { API_PREFIX, type FakeState } from "./fake-state";
import { routeApi } from "./gmail-routes";
import { authorized, guarded } from "./guard";
import { identityRoute } from "./identity";
import { handlePostmaster } from "./postmaster";
import { uploadSend } from "./upload";
import { webRiskSearch } from "./web-risk";

const UPLOAD_SEND_PATH = "/upload/gmail/v1/users/me/messages/send";

const takeFailure = (state: FakeState, path: string) => {
  const index = state.failures.findIndex((failure) => failure.path === path);
  return index === -1 ? undefined : state.failures.splice(index, 1)[0];
};

const googleApi = (
  state: FakeState,
  request: Request,
  url: URL,
  now: number
) => {
  state.requests.push({
    method: request.method,
    path: url.pathname,
    query: url.search,
  });
  if (state.logRequests) {
    console.info(`google fake ${request.method} ${url.pathname}${url.search}`);
  }
  const failure = takeFailure(state, url.pathname);
  if (failure !== undefined) {
    return Promise.resolve(
      apiError(failure.status, "UNAVAILABLE", "The service is unavailable.")
    );
  }
  return guarded(state, request, now, async () =>
    handleCalendar(state.calendar, request, url, now)
  );
};

export const handle = (state: FakeState, request: Request, now: number) => {
  const url = new URL(request.url);
  const identity = identityRoute(state, request, url, now);
  if (identity) {
    return identity;
  }
  if (url.pathname.startsWith("/v2/domains")) {
    state.requests.push({
      method: request.method,
      path: url.pathname,
      query: url.search,
    });
    return handlePostmaster(
      state.postmaster,
      authorized(state, request)
        ? state.consent.tokens.get(bearerOf(request) ?? "")
        : undefined,
      request,
      url
    );
  }
  if (url.pathname === "/v1/uris:search" && request.method === "GET") {
    state.requests.push({
      method: "GET",
      path: url.pathname,
      query: url.search,
    });
    return Promise.resolve(webRiskSearch(state, request, url, now));
  }
  if (url.pathname === "/batch/gmail/v1" && request.method === "POST") {
    return guarded(state, request, now, () =>
      batchResponse(state, request, now)
    );
  }
  if (url.pathname === UPLOAD_SEND_PATH && request.method === "POST") {
    state.requests.push({
      method: "POST",
      path: url.pathname,
      query: url.search,
    });
    if (url.searchParams.get("uploadType") !== "multipart") {
      return Promise.resolve(
        apiError(400, "INVALID_ARGUMENT", "Expected uploadType=multipart")
      );
    }
    return guarded(state, request, now, () => uploadSend(state, request, now));
  }
  if (isCalendarPath(url.pathname)) {
    return googleApi(state, request, url, now);
  }
  if (url.pathname.startsWith(API_PREFIX)) {
    state.requests.push({
      method: request.method,
      path: url.pathname,
      query: url.search,
    });
    const failure = takeFailure(state, url.pathname.slice(API_PREFIX.length));
    if (failure !== undefined) {
      return Promise.resolve(
        apiError(failure.status, "UNAVAILABLE", "The service is unavailable.")
      );
    }
    return guarded(state, request, now, () =>
      routeApi(state, request, url, now)
    );
  }
  return Promise.resolve(notFound());
};
