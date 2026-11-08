import type { FakeState } from "../fake-state";

export const logRequest = (
  state: FakeState,
  method: string,
  url: URL,
  query = url.search
) => {
  state.requests.push({ method, path: url.pathname, query });
  if (state.logRequests) {
    console.info(`google fake ${method} ${url.pathname}${query}`);
  }
};
