const PHOTO_SIZE = 512;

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
    throw new Error("Image editing is unavailable in this browser");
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
};

export const photoBytes = async (canvas: HTMLCanvasElement) => {
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (value) =>
        value
          ? resolve(value)
          : reject(new Error("Could not prepare this image")),
      "image/png"
    )
  );
  return new Uint8Array(await blob.arrayBuffer());
};
