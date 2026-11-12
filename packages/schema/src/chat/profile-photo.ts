import { Schema } from "effect";

const MAX_BYTES = 5 * 1024 * 1024;
const MAX_DIMENSION = 1024;
export const PROFILE_PHOTO_INPUT_MAX_BYTES = 10 * 1024 * 1024;
export const PROFILE_PHOTO_MAX_SIDE = 8192;
export const PROFILE_PHOTO_TYPES = [
  "image/png",
  "image/jpeg",
  "image/gif",
] as const;
const GIF_HEADER = /^GIF8[79]a$/;
const ImageBytes = Schema.String.pipe(
  Schema.maxLength(4 * Math.ceil(MAX_BYTES / 3)),
  Schema.compose(Schema.Uint8ArrayFromBase64)
);
const Crop = Schema.Struct({
  x: Schema.NonNegativeInt,
  y: Schema.NonNegativeInt,
  width: Schema.Int.pipe(Schema.between(1, MAX_DIMENSION)),
});
const Upload = Schema.Struct({
  _tag: Schema.Literal("Upload"),
  image: ImageBytes,
  mimeType: Schema.Literal(...PROFILE_PHOTO_TYPES),
  crop: Schema.optional(Crop),
});

export const profilePhotoDimensions = (bytes: Uint8Array, mime: string) => {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (
    mime === "image/png" &&
    bytes.length >= 33 &&
    [137, 80, 78, 71, 13, 10, 26, 10].every(
      (value, index) => bytes[index] === value
    ) &&
    view.getUint32(8) === 13 &&
    view.getUint32(12) === 0x49_48_44_52
  ) {
    return { width: view.getUint32(16), height: view.getUint32(20) };
  }
  if (
    mime === "image/gif" &&
    bytes.length >= 13 &&
    new TextDecoder().decode(bytes.subarray(0, 6)).match(GIF_HEADER)
  ) {
    return { width: view.getUint16(6, true), height: view.getUint16(8, true) };
  }
  if (mime !== "image/jpeg" || bytes[0] !== 0xff || bytes[1] !== 0xd8) {
    return null;
  }
  let at = 2;
  while (at + 4 <= bytes.length) {
    if (bytes[at] !== 0xff) {
      return null;
    }
    const marker = bytes[at + 1];
    if (marker === 0xff) {
      at++;
      continue;
    }
    if (marker === 0xd9 || marker === 0xda) {
      return null;
    }
    const length = view.getUint16(at + 2);
    if (length < 2 || at + length + 2 > bytes.length) {
      return null;
    }
    if (
      marker !== undefined &&
      [0xc0, 0xc1, 0xc2].includes(marker) &&
      length >= 8
    ) {
      return { width: view.getUint16(at + 7), height: view.getUint16(at + 5) };
    }
    at += length + 2;
  }
  return null;
};

export const ProfilePhotoRequest = Schema.Union(
  Schema.Struct({ _tag: Schema.Literal("Remove") }),
  Upload.pipe(
    Schema.filter(
      (request) => {
        if (request.image.byteLength > MAX_BYTES) {
          return false;
        }
        const size = profilePhotoDimensions(request.image, request.mimeType);
        if (
          !size ||
          size.width < 512 ||
          size.height < 512 ||
          size.width > MAX_DIMENSION ||
          size.height > MAX_DIMENSION
        ) {
          return false;
        }
        return (
          request.crop === undefined ||
          (request.crop.x + request.crop.width <= size.width &&
            request.crop.y + request.crop.width <= size.height)
        );
      },
      {
        message: () =>
          "Choose a PNG, JPEG or GIF between 512 and 1024 pixels, up to 5 MB, with a crop inside the image",
      }
    )
  )
);
export type ProfilePhotoRequest = typeof ProfilePhotoRequest.Type;

export const validateProfilePhotoInput = async (file: Blob) => {
  if (file.size === 0 || file.size > PROFILE_PHOTO_INPUT_MAX_BYTES) {
    return null;
  }
  try {
    const bytes = new Uint8Array(
      await file.slice(0, 1024 * 1024).arrayBuffer()
    );
    const size = profilePhotoDimensions(bytes, file.type);
    return size &&
      size.width > 0 &&
      size.height > 0 &&
      size.width <= PROFILE_PHOTO_MAX_SIDE &&
      size.height <= PROFILE_PHOTO_MAX_SIDE &&
      size.width * size.height <= 16_000_000
      ? size
      : null;
  } catch {
    return null;
  }
};
