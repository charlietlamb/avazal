import {
  AttachmentsTooLarge,
  formatSize,
  InvalidAttachment,
} from "@avazal/schema/attachment";
import { InvalidRecipients, NoMailbox } from "@avazal/schema/mail";
import {
  ComposeCreate,
  ComposeDraft,
  type ComposeDraftId,
} from "@avazal/schema/mail-ai";
import {
  InvalidSendTime,
  SendAccepted,
  SendOptions,
} from "@avazal/schema/outbox";
import { ComposeSenders, InvalidSender } from "@avazal/schema/send-as";
import { browserTimeZone } from "@avazal/schema/zoned-time";
import { Option, Schema } from "effect";
import type { ComposeInput } from "@/mail/compose-saver";
import {
  isNotFound,
  jsonBody,
  MailRequestError,
  request,
} from "@/mail/mail-api";

const COMPOSE_PATH = "/v1/mail/compose";

const decodeDraft = Schema.decodeUnknownSync(ComposeDraft);
const decodeDrafts = Schema.decodeUnknownSync(Schema.Array(ComposeDraft));
const decodeAccepted = Schema.decodeUnknownSync(SendAccepted);
const encodeOptions = Schema.encodeSync(SendOptions);
const decodeSenders = Schema.decodeUnknownSync(ComposeSenders);
const decodeProblem = Schema.decodeUnknownOption(
  Schema.Union(
    NoMailbox,
    InvalidRecipients,
    InvalidSender,
    InvalidSendTime,
    AttachmentsTooLarge,
    InvalidAttachment
  )
);

const draftPath = (id: ComposeDraftId) =>
  `${COMPOSE_PATH}/${encodeURIComponent(id)}`;

export const listComposeDrafts = async (signal?: AbortSignal) => {
  const response = await request(COMPOSE_PATH, { signal });
  return decodeDrafts(await response.json());
};

export const fetchComposeDraft = async (
  id: ComposeDraftId,
  signal?: AbortSignal
) => {
  const response = await request(draftPath(id), { signal });
  return decodeDraft(await response.json());
};

const decodeCreate = Schema.decodeUnknownSync(ComposeCreate);

export const forwardMessage = async (messageId: string) => {
  const response = await request(
    `/v1/mail/messages/${encodeURIComponent(messageId)}/forward`,
    jsonBody("POST", { timeZone: browserTimeZone() })
  );
  return decodeCreate(await response.json());
};

export const createComposeDraft = async (
  fields: ComposeInput & { readonly accountId?: string }
) => {
  const response = await request(COMPOSE_PATH, jsonBody("POST", fields));
  return decodeDraft(await response.json());
};

export const saveComposeDraft = async (
  id: ComposeDraftId,
  fields: ComposeInput
) => {
  const response = await request(draftPath(id), jsonBody("PUT", fields));
  return decodeDraft(await response.json());
};

export const removeComposeDraft = async (id: ComposeDraftId) => {
  await request(draftPath(id), { method: "DELETE" });
};

export const sendComposeDraft = async (
  id: ComposeDraftId,
  options: SendOptions
) => {
  const response = await request(
    `${draftPath(id)}/send`,
    jsonBody("POST", encodeOptions(options))
  );
  return decodeAccepted(await response.json());
};

export const fetchComposeSenders = async (
  accountId: string | undefined,
  signal?: AbortSignal
) => {
  const query =
    accountId === undefined
      ? ""
      : `?${new URLSearchParams({ accountId }).toString()}`;
  const response = await request(`/v1/mail/send-as${query}`, { signal });
  return decodeSenders(await response.json());
};

const problemOf = (error: unknown) =>
  error instanceof MailRequestError
    ? Option.getOrNull(decodeProblem(error.body))
    : null;

export const composeProblem = (error: unknown) => {
  const problem = problemOf(error);
  if (problem?._tag === "NoMailbox") {
    return "Connect Gmail to write and send mail.";
  }
  if (problem?._tag === "InvalidRecipients") {
    return problem.invalid.length === 0
      ? "Add a recipient."
      : `Gmail can't send to ${problem.invalid.join(", ")}.`;
  }
  if (problem?._tag === "InvalidSender") {
    return `Gmail won't send from ${problem.email}. Pick another From address.`;
  }
  if (problem?._tag === "AttachmentsTooLarge") {
    return `Attachments come to ${formatSize(problem.size)}. Gmail sends up to 25 MB.`;
  }
  if (problem?._tag === "InvalidAttachment") {
    return `${problem.filename} didn't finish uploading. Remove it and attach it again.`;
  }
  if (problem?._tag === "InvalidSendTime") {
    return problem.reason === "past"
      ? "That time has passed. Pick a later one."
      : "Pick a time in the next year.";
  }
  return isNotFound(error) ? "This draft is gone." : null;
};
