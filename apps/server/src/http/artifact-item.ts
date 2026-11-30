import type { ArtifactBody } from "@avazal/agents/services/artifacts";
import { HttpServerResponse } from "@effect/platform";
import {
  contentDisposition,
  SANDBOXED_FILE_HEADERS,
} from "./content-disposition";

export const artifactItemResponse = (
  { bytes, item }: ArtifactBody,
  download: "1" | undefined
) =>
  HttpServerResponse.uint8Array(bytes, {
    contentType: item.mimeType,
    headers: {
      "cache-control": "private, max-age=604800, immutable",
      "content-disposition": contentDisposition(
        download === "1" ? "attachment" : "inline",
        item.name
      ),
      ...SANDBOXED_FILE_HEADERS,
    },
  });
