import {
  MAX_IMAGE_DATA,
  type RunImage,
  RunImageType,
} from "@avazal/schema/agents/runs/image";
import { Encoding, Schema } from "effect";

const MAX_EDGE = 1568;
const QUALITIES = [0.85, 0.7, 0.55, 0.4] as const;
const PASTED_NAME = "Pasted image.png";

const isRunImageType = Schema.is(RunImageType);

const base64Of = async (blob: Blob) =>
  Encoding.encodeBase64(new Uint8Array(await blob.arrayBuffer()));

const fits = (data: string) => data.length <= MAX_IMAGE_DATA;

const shrunk = async (blob: Blob) => {
  const bitmap = await createImageBitmap(blob);
  const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
  const canvas = new OffscreenCanvas(
    Math.round(bitmap.width * scale),
    Math.round(bitmap.height * scale)
  );
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas;
};

const asJpeg = async (
  canvas: OffscreenCanvas,
  qualities: readonly number[]
): Promise<string | null> => {
  const [quality, ...rest] = qualities;
  if (quality === undefined) {
    return null;
  }
  const data = await base64Of(
    await canvas.convertToBlob({ type: "image/jpeg", quality })
  );
  return fits(data) ? data : asJpeg(canvas, rest);
};

const encoded = async (blob: Blob, name: string): Promise<RunImage | null> => {
  if (!isRunImageType(blob.type)) {
    return null;
  }
  const original = await base64Of(blob);
  if (fits(original)) {
    return { name, mimeType: blob.type, data: original };
  }
  const data = await asJpeg(await shrunk(blob), QUALITIES);
  return data === null ? null : { name, mimeType: "image/jpeg", data };
};

export const runImageOf = (blob: Blob, name = PASTED_NAME) =>
  encoded(blob, name || PASTED_NAME).catch(() => null);

export const imageSrc = (image: RunImage) =>
  `data:${image.mimeType};base64,${image.data}`;
