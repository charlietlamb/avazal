import { TRACE_ID_HEADER } from "@avazal/schema/errors";
import { InboxPage } from "@avazal/schema/mail";
import {
  type SenderOverrideRequest,
  type ThreadAction,
  ThreadDetail,
} from "@avazal/schema/mail-ai";
import { Schema } from "effect";
import { fetchRead } from "@/lib/desktop-read";
import { type MailView, matchView } from "@/mail/mail-view";
import { DEFAULT_TAB } from "@/mail/tabs";

const decodeInboxPage = Schema.decodeUnknownSync(InboxPage);
const decodeThreadDetail = Schema.decodeUnknownSync(ThreadDetail);

export class MailRequestError extends Error {
  readonly body: unknown;
  readonly status: number;
  readonly traceId: string | null;

  constructor(
    path: string,
    status: number,
    body: unknown = null,
    traceId: string | null = null
  ) {
    super(`${path} ${status}`);
    this.status = status;
    this.body = body;
    this.traceId = traceId;
  }
}

const errorBody = (response: Response): Promise<unknown> =>
  response.json().catch(() => null);

const READ_TIMEOUT_MS = 30_000;

const isRead = (init?: RequestInit) =>
  (init?.method ?? "GET").toUpperCase() === "GET";

const withReadTimeout = (init?: RequestInit): RequestInit | undefined =>
  isRead(init)
    ? {
        ...init,
        cache: "no-store",
        signal: AbortSignal.any([
          ...(init?.signal ? [init.signal] : []),
          AbortSignal.timeout(READ_TIMEOUT_MS),
        ]),
      }
    : init;

export const request = async (path: string, init?: RequestInit) => {
  const response = await (isRead(init)
    ? fetchRead(path, withReadTimeout(init) ?? {})
    : fetch(path, init));
  if (!response.ok) {
    throw new MailRequestError(
      path,
      response.status,
      await errorBody(response),
      response.headers.get(TRACE_ID_HEADER)
    );
  }
  return response;
};

export const jsonBody = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { "content-type": "application/json" },
  body: JSON.stringify(body),
});

const viewParam = (view: MailView): [string, string] =>
  matchView<[string, string]>(view, {
    tab: (tab) => ["tab", tab],
    label: (label) => ["label", label],
    folder: (folder) => ["folder", folder],
    scheduled: () => ["tab", DEFAULT_TAB],
  });

export const fetchInboxPage = async (
  view: MailView,
  limit: number,
  signal?: AbortSignal
) => {
  const params = new URLSearchParams([
    viewParam(view),
    ["limit", String(limit)],
  ]);
  const response = await request(`/v1/mail/threads?${params}`, { signal });
  return decodeInboxPage(await response.json());
};

export const fetchThreadDetail = async (
  threadId: string,
  signal?: AbortSignal
) => {
  const response = await request(
    `/v1/mail/threads/${encodeURIComponent(threadId)}`,
    { signal }
  );
  return decodeThreadDetail(await response.json());
};

export const actOnThread = async ({
  threadId,
  action,
}: {
  readonly threadId: string;
  readonly action: ThreadAction;
}) => {
  await request(
    `/v1/mail/threads/${encodeURIComponent(threadId)}/actions`,
    jsonBody("POST", { action })
  );
};

export const putSenderOverride = async (
  email: string,
  body: SenderOverrideRequest
) => {
  await request(
    `/v1/mail/senders/${encodeURIComponent(email)}/override`,
    jsonBody("PUT", body)
  );
};

const hasStatus = (error: unknown, status: number) =>
  error instanceof MailRequestError && error.status === status;

export const isNotFound = (error: unknown) => hasStatus(error, 404);
