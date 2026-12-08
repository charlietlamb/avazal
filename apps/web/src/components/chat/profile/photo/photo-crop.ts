import { Data } from "effect";

const PHOTO_SIZE = 512;

class PhotoEncodingFailed extends Data.TaggedError("PhotoEncodingFailed")<{
  readonly message: string;
}> {}

export interface PhotoCrop {
  readonly x: number;
  readonly y: number;
  readonly zoom: number;
}

export const drawPhoto = (
  canvas: HTMLCanvasElement,
  image: ImageBitmap,
  crop: PhotoCrop
) => {
  const context = canvas.getContext("2d");
  if (!context) {
    return "Image editing is unavailable in this browser";
  }
  const size = Math.min(image.width, image.height) / crop.zoom;
  canvas.width = PHOTO_SIZE;
  canvas.height = PHOTO_SIZE;
  context.clearRect(0, 0, PHOTO_SIZE, PHOTO_SIZE);
  context.drawImage(
    image,
    (image.width - size) * crop.x,
    (image.height - size) * crop.y,
    size,
    size,
    0,
    0,
    PHOTO_SIZE,
    PHOTO_SIZE
  );
  return null;
};

export const photoBytes = async (canvas: HTMLCanvasElement) => {
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/png")
  );
  if (blob === null) {
    throw new PhotoEncodingFailed({ message: "Could not prepare this image" });
  }
  return new Uint8Array(await blob.arrayBuffer());
};
