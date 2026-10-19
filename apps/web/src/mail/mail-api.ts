import { InboxPage } from "@avazal/schema/mail";
import {
  type SenderOverrideRequest,
  type Tab,
  ThreadDetail,
} from "@avazal/schema/mail-ai";
import { Schema } from "effect";

const INBOX_LIMIT = 100;

const decodeInboxPage = Schema.decodeUnknownSync(InboxPage);
const decodeThreadDetail = Schema.decodeUnknownSync(ThreadDetail);

class MailRequestError extends Error {
  readonly status: number;

  constructor(path: string, status: number) {
    super(`${path} ${status}`);
    this.status = status;
  }
}

const request = async (path: string, init?: RequestInit) => {
  const response = await fetch(path, init);
  if (!response.ok) {
    throw new MailRequestError(path, response.status);
  }
  return response;
};

export const fetchInboxPage = async (tab: Tab) => {
  const params = new URLSearchParams({ tab, limit: String(INBOX_LIMIT) });
  const response = await request(`/v1/mail/threads?${params}`);
  return decodeInboxPage(await response.json());
};

export const fetchThreadDetail = async (threadId: string) => {
  const response = await request(
    `/v1/mail/threads/${encodeURIComponent(threadId)}`
  );
  return decodeThreadDetail(await response.json());
};

export const putSenderOverride = async (
  email: string,
  body: SenderOverrideRequest
) => {
  await request(`/v1/mail/senders/${encodeURIComponent(email)}/override`, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
};

export const isNotFound = (error: unknown) =>
  error instanceof MailRequestError && error.status === 404;
