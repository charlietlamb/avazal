import { parseRetryAfter } from "@avazal/schema/providers/retry";
import { Duration, Option, Schema } from "effect";
import { net, type Session } from "electron";
import type { SlackSession } from "../session/slack-session";
import type { SlackResponse } from "./slack-transport";

const SLACK_API = "https://app.slack.com/api/";
const API_TIMEOUT_MS = 10_000;

export const FAILED_RESPONSE: SlackResponse = {
  ok: false,
  status: 0,
  json: null,
  retryAfterMs: null,
};

const decodeJson = Schema.decodeUnknownOption(Schema.parseJson());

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

const retryAfterMs = (header: string | undefined) =>
  Option.getOrNull(
    Option.map(parseRetryAfter(header, Date.now()), Duration.toMillis)
  );

export const slackApiPost = async (
  slack: SlackSession,
  method: string,
  body: URLSearchParams
): Promise<SlackResponse> => {
  const response = await slackRequest(slack.session, {
    method: "POST",
    url: SLACK_API + method,
    headers: {
      ...slack.headers,
      "content-type": "application/x-www-form-urlencoded",
    },
    body: body.toString(),
    timeoutMs: API_TIMEOUT_MS,
  });
  if (response === null) {
    return FAILED_RESPONSE;
  }
  return {
    ok: response.status >= 200 && response.status < 300,
    status: response.status,
    json: Option.getOrNull(decodeJson(response.body)),
    retryAfterMs: retryAfterMs(response.retryAfter),
  };
};
