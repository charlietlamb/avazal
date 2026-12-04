import { Either, Encoding } from "effect";
import type { RunImage } from "./schema/image";

export const imageBytes = (image: RunImage) =>
  Encoding.decodeBase64(image.data).pipe(
    Either.getOrElse(() => new Uint8Array())
  );

export const imageBlob = (image: RunImage) =>
  new Blob([new Uint8Array(imageBytes(image))], { type: image.mimeType });
