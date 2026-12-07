import type { FileBody } from "@avazal/chat/ports/chat-provider-types";
import { HttpServerResponse } from "@effect/platform";
import { SANDBOXED_FILE_HEADERS } from "../http/content-disposition";

export const sharedImageResponse = ({
  bytes,
  contentLength,
  contentType,
}: FileBody) =>
  HttpServerResponse.stream(bytes, {
    contentType: contentType ?? undefined,
    headers: {
      ...(contentLength === null
        ? {}
        : { "content-length": String(contentLength) }),
      ...SANDBOXED_FILE_HEADERS,
    },
  });
