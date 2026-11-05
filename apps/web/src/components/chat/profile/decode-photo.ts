import {
  PROFILE_PHOTO_INPUT_MAX_BYTES,
  PROFILE_PHOTO_MAX_SIDE,
  PROFILE_PHOTO_TYPES,
  validateProfilePhotoInput,
} from "@avazal/schema/chat-profile-photo";

const TYPES = new Set<string>(PROFILE_PHOTO_TYPES);

export const PHOTO_ACCEPT = PROFILE_PHOTO_TYPES.join(",");

const UNSUPPORTED = "Choose a PNG, JPEG or GIF up to 10 MB.";
const UNREADABLE = "This image could not be opened. Choose a PNG, JPEG or GIF.";
const TOO_LARGE = "Choose an image up to 8192 pixels on each side.";

export const photoFileProblem = (file: File) =>
  TYPES.has(file.type) && file.size <= PROFILE_PHOTO_INPUT_MAX_BYTES
    ? null
    : UNSUPPORTED;

const outOfBounds = (image: ImageBitmap) =>
  image.width < 1 ||
  image.height < 1 ||
  image.width > PROFILE_PHOTO_MAX_SIDE ||
  image.height > PROFILE_PHOTO_MAX_SIDE;

export const decodePhoto = async (
  file: File
): Promise<ImageBitmap | string> => {
  const size = await validateProfilePhotoInput(file).catch(() => null);
  if (!size) {
    return UNREADABLE;
  }
  const image = await createImageBitmap(file).catch(() => null);
  if (!image) {
    return UNREADABLE;
  }
  if (outOfBounds(image)) {
    image.close();
    return TOO_LARGE;
  }
  return image;
};
