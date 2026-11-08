import { encodeMime } from "@avazal/mail/domain/mime/mime";
import type {
  MessageId,
  ResolvedEmail,
} from "@avazal/mail/domain/mime/outgoing";
import { HttpClientRequest } from "@effect/platform";
import { Clock, Effect } from "effect";
import { GMAIL_API_PATH } from "../transport/gmail-transport";
import { uploadBody } from "./attachments";

const UPLOAD_THRESHOLD_BYTES = 5 * 1024 * 1024;
const NOT_BOUNDARY = /[^A-Za-z0-9]+/g;

export const rawMessage = (email: ResolvedEmail) =>
  Effect.map(Clock.currentTimeMillis, (millis) =>
    encodeMime(email, new Date(millis), { bccHeader: true })
  );

const uploadBoundary = (messageId: MessageId) =>
  `avz_upload_${messageId.slice(1, -1).replace(NOT_BOUNDARY, "_")}`;

export const sendRequest = (
  gmailApiUrl: string,
  email: ResolvedEmail,
  raw: string
) => {
  const threadId = email.threading?.providerThreadId;
  if (Buffer.byteLength(raw) <= UPLOAD_THRESHOLD_BYTES) {
    return HttpClientRequest.post(
      `${gmailApiUrl}${GMAIL_API_PATH}/messages/send`
    ).pipe(
      HttpClientRequest.bodyUnsafeJson({
        raw: Buffer.from(raw).toString("base64url"),
        ...(threadId === undefined ? {} : { threadId }),
      })
    );
  }
  const boundary = uploadBoundary(email.messageId);
  return HttpClientRequest.post(
    `${gmailApiUrl}/upload${GMAIL_API_PATH}/messages/send`
  ).pipe(
    HttpClientRequest.setUrlParam("uploadType", "multipart"),
    HttpClientRequest.bodyText(
      uploadBody(boundary, raw, threadId),
      `multipart/related; boundary=${boundary}`
    )
  );
};
