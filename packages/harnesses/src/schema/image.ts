import { Schema } from "effect";

export const MAX_IMAGE_DATA = 700_000;

export const RunImageType = Schema.Literal(
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp"
);
export type RunImageType = typeof RunImageType.Type;

export const RunImage = Schema.Struct({
  name: Schema.String.pipe(Schema.maxLength(200)),
  mimeType: RunImageType,
  data: Schema.String.pipe(
    Schema.minLength(1),
    Schema.maxLength(MAX_IMAGE_DATA),
    Schema.pattern(/^[A-Za-z0-9+/]+={0,2}$/)
  ),
});
export type RunImage = typeof RunImage.Type;
