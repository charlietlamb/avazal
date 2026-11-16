import type { RunImage } from "@avazal/schema/agents/runs/image";
import { Either, Encoding } from "effect";

export const imageBytes = (image: RunImage) =>
  Encoding.decodeBase64(image.data).pipe(
    Either.getOrElse(() => new Uint8Array())
  );

export const imageBlob = (image: RunImage) =>
  new Blob([new Uint8Array(imageBytes(image))], { type: image.mimeType });
