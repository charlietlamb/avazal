import type { MessagePart } from "./wire";

export interface AttachmentPart {
  readonly attachmentId: string | undefined;
  readonly contentType: string;
  readonly data: string | undefined;
  readonly filename: string;
}

export const attachmentParts = (
  part: MessagePart
): readonly AttachmentPart[] => {
  const own: readonly AttachmentPart[] =
    (part.filename ?? "") === ""
      ? []
      : [
          {
            filename: part.filename ?? "",
            contentType: part.mimeType,
            attachmentId: part.body?.attachmentId,
            data: part.body?.data,
          },
        ];
  return [...own, ...(part.parts ?? []).flatMap(attachmentParts)];
};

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
