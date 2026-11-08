import type {
  FileBody,
  FileVariant,
  StoredFile,
} from "@avazal/chat/ports/chat-provider-types";
import type { ChatFile } from "@avazal/schema/chat/messages/message";
import { HttpServerResponse } from "@effect/platform";
import { Duration } from "effect";
import {
  contentDisposition,
  SANDBOXED_FILE_HEADERS,
} from "../../../http/content-disposition";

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

export const serverTiming = (phases: Readonly<Record<string, number>>) =>
  Object.entries(phases)
    .map(([name, millis]) => `${name};dur=${Math.round(millis)}`)
    .join(", ");

export const notModified = (tag: string, timing: string) =>
  HttpServerResponse.empty({
    status: 304,
    headers: {
      "cache-control": FILE_CACHE,
      etag: tag,
      "server-timing": timing,
    },
  });

export const tryAgainLater = (retryAfter: Duration.Duration, timing: string) =>
  HttpServerResponse.text("Slack didn't send this file. Try again shortly.", {
    status: 503,
    headers: {
      "cache-control": "no-store",
      "retry-after": String(
        Math.max(1, Math.ceil(Duration.toSeconds(retryAfter)))
      ),
      "server-timing": timing,
    },
  });

const optionalHeader = (name: string, value: string | number | null) =>
  value === null ? {} : { [name]: String(value) };

export const fileResponse = (input: {
  readonly body: FileBody;
  readonly download: boolean;
  readonly fileId: string;
  readonly meta: ChatFile | null;
  readonly timing: string;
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
      "server-timing": input.timing,
      ...(thumb ? {} : { "accept-ranges": "bytes" }),
      ...optionalHeader("content-range", contentRange),
      ...optionalHeader("content-length", contentLength),
    },
  });
};
