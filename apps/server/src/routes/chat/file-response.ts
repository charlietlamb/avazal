import type {
  FileBody,
  FileVariant,
  StoredFile,
} from "@avazal/chat/chat-provider";
import type { ExternalId } from "@avazal/schema/chat-ids";
import type { ChatFile } from "@avazal/schema/chat-message";
import { HttpServerResponse } from "@effect/platform";
import {
  contentDisposition,
  SANDBOXED_FILE_HEADERS,
} from "../../http/content-disposition";

const FILE_CACHE = "private, max-age=604800, immutable";
const PARTIAL_CACHE = "private, max-age=300";
const BYTE_RANGE = /^bytes=\d*-\d*$/;
const OCTET_STREAM = "application/octet-stream";

const fileRange = (variant: FileVariant, header: string | undefined) =>
  variant === "full" &&
  header !== undefined &&
  header !== "bytes=-" &&
  BYTE_RANGE.test(header)
    ? header
    : undefined;

export const fileOptions = (
  variant: FileVariant,
  rangeHeader: string | undefined,
  stored: StoredFile | null
) => {
  const range = fileRange(variant, rangeHeader);
  return {
    ...(range === undefined ? {} : { range }),
    ...(stored === null ? {} : { source: stored.source }),
  };
};

export const fileTag = (fileId: string, variant: FileVariant) =>
  `"${fileId}:${variant}"`;

export const notModified = (tag: string) =>
  HttpServerResponse.empty({
    status: 304,
    headers: { "cache-control": FILE_CACHE, etag: tag },
  });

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
      ...(contentRange === null
        ? {
            "cache-control": FILE_CACHE,
            etag: fileTag(input.fileId, input.variant),
          }
        : { "cache-control": PARTIAL_CACHE }),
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
