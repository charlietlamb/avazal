import type { FileBody, FileVariant } from "@avazal/chat/chat-provider";
import type { ExternalId } from "@avazal/schema/chat-ids";
import type { ChatFile } from "@avazal/schema/chat-message";
import { HttpServerResponse } from "@effect/platform";
import {
  contentDisposition,
  SANDBOXED_FILE_HEADERS,
} from "../../http/content-disposition";

const FILE_CACHE = "private, max-age=300";
const BYTE_RANGE = /^bytes=\d*-\d*$/;
const OCTET_STREAM = "application/octet-stream";

export const fileRange = (variant: FileVariant, header: string | undefined) =>
  variant === "full" &&
  header !== undefined &&
  header !== "bytes=-" &&
  BYTE_RANGE.test(header)
    ? header
    : undefined;

const optionalHeader = (name: string, value: string | number | null) =>
  value === null ? {} : { [name]: String(value) };

export const fileResponse = (input: {
  readonly body: FileBody;
  readonly download: boolean;
  readonly fileId: string;
  readonly meta: ChatFile | null;
  readonly variant: FileVariant;
}) => {
  const thumb = input.variant === "thumb";
  const { bytes, contentLength, contentRange, contentType } = input.body;
  const declaredType = thumb ? contentType : input.meta?.mimeType;
  return HttpServerResponse.stream(bytes, {
    status: contentRange === null ? 200 : 206,
    contentType: declaredType ?? contentType ?? OCTET_STREAM,
    headers: {
      "cache-control": FILE_CACHE,
      "content-disposition": contentDisposition(
        input.download ? "attachment" : "inline",
        input.meta?.name ?? input.fileId
      ),
      ...SANDBOXED_FILE_HEADERS,
      ...(thumb ? {} : { "accept-ranges": "bytes" }),
      ...optionalHeader("content-range", contentRange),
      ...optionalHeader("content-length", contentLength),
    },
  });
};

export const messageCursor = (urlParams: {
  readonly after?: ExternalId | undefined;
  readonly around?: ExternalId | undefined;
  readonly before?: ExternalId | undefined;
  readonly limit?: number | undefined;
}) => ({
  ...(urlParams.before === undefined ? {} : { before: urlParams.before }),
  ...(urlParams.after === undefined ? {} : { after: urlParams.after }),
  ...(urlParams.around === undefined ? {} : { around: urlParams.around }),
  ...(urlParams.limit === undefined ? {} : { limit: urlParams.limit }),
});
