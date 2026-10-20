import type { ReceivedFile } from "@avazal/mail/mail-provider";
import type { MessagePart } from "./wire";

export interface AttachmentPart {
  readonly attachmentId: string | undefined;
  readonly contentType: string;
  readonly data: string | undefined;
  readonly filename: string;
  readonly inline: boolean;
  readonly size: number;
}

const INLINE_DISPOSITION = /^\s*inline/i;

const headerOf = (part: MessagePart, name: string) =>
  part.headers?.find((header) => header.name.toLowerCase() === name)?.value;

const isInlineImage = (part: MessagePart) =>
  headerOf(part, "content-id") !== undefined &&
  INLINE_DISPOSITION.test(headerOf(part, "content-disposition") ?? "inline");

const attachmentParts = (part: MessagePart): readonly AttachmentPart[] => {
  const own: readonly AttachmentPart[] =
    (part.filename ?? "") === ""
      ? []
      : [
          {
            filename: part.filename ?? "",
            contentType: part.mimeType,
            attachmentId: part.body?.attachmentId,
            data: part.body?.data,
            inline: isInlineImage(part),
            size:
              part.body?.size ??
              Buffer.byteLength(part.body?.data ?? "", "base64url"),
          },
        ];
  return [...own, ...(part.parts ?? []).flatMap(attachmentParts)];
};

export const listedAttachments = (part: MessagePart) =>
  attachmentParts(part).filter((attachment) => !attachment.inline);

export const receivedFiles = (part: MessagePart): readonly ReceivedFile[] =>
  listedAttachments(part).map(({ filename, contentType, size }) => ({
    filename,
    contentType,
    size,
  }));

export const uploadBody = (
  boundary: string,
  raw: string,
  threadId: string | undefined
) =>
  [
    `--${boundary}`,
    "Content-Type: application/json; charset=UTF-8",
    "",
    JSON.stringify(threadId === undefined ? {} : { threadId }),
    `--${boundary}`,
    "Content-Type: message/rfc822",
    "",
    raw,
    `--${boundary}--`,
    "",
  ].join("\r\n");
