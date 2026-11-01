import { net, type Session } from "electron";

export interface SlackHttpRequest {
  readonly body?: string;
  readonly headers: Readonly<Record<string, string>>;
  readonly method: "GET" | "POST";
  readonly timeoutMs: number;
  readonly url: string;
}

export interface SlackHttpResponse {
  readonly body: string;
  readonly retryAfter: string | undefined;
  readonly status: number;
}

export const decodeBody = (chunks: readonly Buffer[]) =>
  Buffer.concat(chunks).toString("utf8");

const firstHeader = (header: string | string[] | undefined) =>
  Array.isArray(header) ? header[0] : header;

export const slackRequest = (
  slackSession: Session,
  { body, headers, method, timeoutMs, url }: SlackHttpRequest
) =>
  new Promise<SlackHttpResponse | null>((resolve) => {
    let settled = false;
    const settle = (response: SlackHttpResponse | null) => {
      if (settled) {
        return;
      }
      settled = true;
      clearTimeout(timer);
      resolve(response);
    };
    const request = net.request({
      method,
      url,
      session: slackSession,
      useSessionCookies: true,
    });
    const timer = setTimeout(() => {
      request.abort();
      settle(null);
    }, timeoutMs);
    for (const [name, value] of Object.entries(headers)) {
      request.setHeader(name, value);
    }
    const chunks: Buffer[] = [];
    request.on("response", (response) => {
      response.on("data", (chunk) => {
        chunks.push(chunk);
      });
      response.on("end", () =>
        settle({
          body: decodeBody(chunks),
          retryAfter: firstHeader(response.headers["retry-after"]),
          status: response.statusCode ?? 0,
        })
      );
      response.on("aborted", () => settle(null));
      response.on("error", () => settle(null));
    });
    request.on("abort", () => settle(null));
    request.on("error", () => settle(null));
    if (body !== undefined) {
      request.write(body);
    }
    request.end();
  });
