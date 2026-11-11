import { Schema } from "effect";
import { ExternalId } from "../ids";

export const UploadedFile = Schema.Struct({
  fileId: ExternalId,
  name: Schema.String,
  mimeType: Schema.String,
  size: Schema.NonNegativeInt,
});
export type UploadedFile = typeof UploadedFile.Type;
