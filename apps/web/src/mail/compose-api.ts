import { InvalidRecipients, NoMailbox } from "@avazal/schema/mail";
import { ComposeDraft, type ComposeDraftId } from "@avazal/schema/mail-ai";
import { SendAccepted, SendOptions } from "@avazal/schema/outbox";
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
const decodeProblem = Schema.decodeUnknownOption(
  Schema.Union(NoMailbox, InvalidRecipients)
);

const draftPath = (id: ComposeDraftId) =>
  `${COMPOSE_PATH}/${encodeURIComponent(id)}`;

export const listComposeDrafts = async () => {
  const response = await request(COMPOSE_PATH);
  return decodeDrafts(await response.json());
};

export const fetchComposeDraft = async (id: ComposeDraftId) => {
  const response = await request(draftPath(id));
  return decodeDraft(await response.json());
};

export const createComposeDraft = async (fields: ComposeInput) => {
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
  return isNotFound(error) ? "This draft is gone." : null;
};
