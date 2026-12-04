import { RunImageType } from "@avazal/harnesses/schema/image";
import { Schema } from "effect";
import { PrefixedId } from "../../ids/prefixed-id";

export const ArtifactId = PrefixedId(
  "aart_",
  "ArtifactId",
  "File or page a run saved"
);
export type ArtifactId = typeof ArtifactId.Type;

export const ArtifactKind = Schema.Literal(
  "page",
  "images",
  "report",
  "file"
).annotations({
  identifier: "ArtifactKind",
  description:
    "page: one self-contained text/html file, shown sandboxed with inline scripts and styles only. images: one to twelve PNG, JPEG, GIF or WebP screenshots. report: one text/markdown file. file: any one file, offered as a download.",
});
export type ArtifactKind = typeof ArtifactKind.Type;

export const ArtifactVisibility = Schema.Literal("private", "org");
export type ArtifactVisibility = typeof ArtifactVisibility.Type;

export const MAX_ARTIFACT_BYTES = 5_000_000;
export const MAX_ARTIFACT_IMAGES = 12;
const MAX_BASE64 = Math.ceil(MAX_ARTIFACT_BYTES / 3) * 4;
const MAX_TOTAL_BASE64 = MAX_BASE64 * 4;

const FileName = Schema.NonEmptyTrimmedString.pipe(Schema.maxLength(200));
const MimeType = Schema.String.pipe(
  Schema.pattern(/^[a-z]+\/[a-z0-9.+-]+$/i),
  Schema.maxLength(120)
);

export const ArtifactItem = Schema.Struct({
  name: FileName,
  mimeType: MimeType,
  size: Schema.NonNegativeInt,
  width: Schema.optional(Schema.Int),
  height: Schema.optional(Schema.Int),
});
export type ArtifactItem = typeof ArtifactItem.Type;

export const ArtifactFile = Schema.Struct({
  name: FileName,
  mimeType: MimeType,
  data: Schema.String.pipe(
    Schema.minLength(1),
    Schema.maxLength(MAX_BASE64),
    Schema.pattern(/^[A-Za-z0-9+/]+={0,2}$/)
  ).annotations({ description: "The file's bytes, base64 encoded." }),
});
export type ArtifactFile = typeof ArtifactFile.Type;

const isImage = Schema.is(RunImageType);

const ACCEPTS: {
  readonly [K in ArtifactKind]: (mimeType: string) => boolean;
} = {
  page: (mimeType) => mimeType === "text/html",
  images: isImage,
  report: (mimeType) => mimeType === "text/markdown",
  file: () => true,
};

const fitsKind = ({
  files,
  kind,
}: {
  readonly files: readonly ArtifactFile[];
  readonly kind: ArtifactKind;
}) =>
  (kind === "images" || files.length === 1) &&
  files.every((file) => ACCEPTS[kind](file.mimeType)) &&
  files.reduce((sum, file) => sum + file.data.length, 0) <= MAX_TOTAL_BASE64;

export const ArtifactInput = Schema.Struct({
  kind: ArtifactKind,
  title: Schema.NonEmptyTrimmedString.pipe(Schema.maxLength(120)),
  files: Schema.Array(ArtifactFile).pipe(
    Schema.minItems(1),
    Schema.maxItems(MAX_ARTIFACT_IMAGES)
  ),
}).pipe(
  Schema.filter(
    (input) =>
      fitsKind(input) ||
      "page, report and file take exactly one file; page needs text/html, report text/markdown and images PNG, JPEG, GIF or WebP. All files together stay under 20 MB."
  )
);
export type ArtifactInput = typeof ArtifactInput.Type;

export const totalSize = (items: readonly ArtifactItem[]) =>
  items.reduce((sum, item) => sum + item.size, 0);
