import { injectedFailure } from "../failures";
import type { FakeState } from "../fake-state";
import { routeApi } from "../http/gmail-routes";
import { logRequest } from "../http/request-log";

const CONTENT_ID = /^Content-ID: ?(.*)$/im;
const REQUEST_LINE = /^(GET|POST) (\S+)/m;
const BOUNDARY = /boundary=(.+)$/;
const ANGLE_BRACKETS = /[<>]/g;

const batchParts = (body: string, boundary: string) =>
  body
    .split(`--${boundary}`)
    .map((part) => part.trim())
    .filter((part) => part.length > 0 && part !== "--")
    .map((part) => {
      const contentId = part.match(CONTENT_ID)?.[1]?.trim() ?? "";
      const requestLine = part.match(REQUEST_LINE);
      return {
        contentId,
        method: requestLine?.[1] ?? "GET",
        path: requestLine?.[2] ?? "/",
      };
    });

export const batchResponse = async (
  state: FakeState,
  request: Request,
  now: number
) => {
  const boundary =
    request.headers.get("content-type")?.match(BOUNDARY)?.[1] ?? "";
  const parts = batchParts(await request.text(), boundary);
  const responseBoundary = "batch_fake";
  const rendered = await Promise.all(
    parts.map(async (part) => {
      const url = new URL(part.path, "http://fake.local");
      logRequest(state, part.method, url);
      const response =
        injectedFailure(state, url.pathname) ??
        (await routeApi(
          state,
          new Request(url, { method: part.method }),
          url,
          now
        ));
      return [
        `--${responseBoundary}`,
        "Content-Type: application/http",
        `Content-ID: <response-${part.contentId.replace(ANGLE_BRACKETS, "")}>`,
        "",
        `HTTP/1.1 ${response.status} ${response.statusText || "OK"}`,
        "Content-Type: application/json; charset=UTF-8",
        "",
        await response.text(),
      ].join("\r\n");
    })
  );
  return new Response(`${rendered.join("\r\n")}\r\n--${responseBoundary}--`, {
    headers: {
      "content-type": `multipart/mixed; boundary=${responseBoundary}`,
    },
  });
};
