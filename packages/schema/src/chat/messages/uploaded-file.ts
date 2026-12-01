import { Schema } from "effect";
import { SlackFileId } from "../ids";

export const UploadedFile = Schema.Struct({
  fileId: SlackFileId,
  name: Schema.String,
  mimeType: Schema.String,
  size: Schema.NonNegativeInt,
});
export type UploadedFile = typeof UploadedFile.Type;
