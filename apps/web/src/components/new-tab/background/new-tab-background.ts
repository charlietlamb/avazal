import { deleteEntry, readEntry, writeEntry } from "@/data/device-cache/store";
import { createStore, useStore } from "@/lib/storage/external-store";

const KEY = "new-tab-background";
const MAX_SIDE = 2560;
const QUALITY = 0.9;
const MAX_BYTES = 25 * 1024 * 1024;
const GIF = "image/gif";
const TYPES = ["image/png", "image/jpeg", "image/webp", "image/avif", GIF];
const UNSUPPORTED = "Choose a PNG, JPEG, WebP, AVIF or GIF up to 25 MB.";
const UNREADABLE = "This image could not be opened.";

export const BACKGROUND_ACCEPT = TYPES.join(",");
const UNSAVED = "The background could not be saved on this device.";

export interface NewTabBackground {
  readonly moving: boolean;
  readonly src: string;
}

const background = createStore<NewTabBackground | null>(null);
let loaded = false;
let changes = 0;

const show = (blob: Blob | undefined) => {
  changes += 1;
  const previous = background.get();
  if (previous !== null) {
    URL.revokeObjectURL(previous.src);
  }
  background.set(
    blob === undefined
      ? null
      : { moving: blob.type === GIF, src: URL.createObjectURL(blob) }
  );
};

const load = () => {
  const before = changes;
  readEntry<Blob>(KEY).then(
    (blob) => {
      if (changes === before) {
        show(blob);
      }
    },
    () => undefined
  );
};

const store = {
  ...background,
  subscribe: (listener: () => void) => {
    if (!loaded) {
      loaded = true;
      load();
    }
    return background.subscribe(listener);
  },
};

const shrink = (image: ImageBitmap) => {
  const scale = Math.min(1, MAX_SIDE / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  canvas.getContext("2d")?.drawImage(image, 0, 0, canvas.width, canvas.height);
  return new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", QUALITY)
  );
};

const prepare = async (file: File) => {
  const image = await createImageBitmap(file).catch(() => null);
  if (image === null) {
    return null;
  }
  const blob = file.type === GIF ? file : await shrink(image).catch(() => null);
  image.close();
  return blob;
};

export const useNewTabBackground = () => useStore(store);

export const uploadNewTabBackground = async (file: File) => {
  if (!TYPES.includes(file.type) || file.size > MAX_BYTES) {
    return UNSUPPORTED;
  }
  const blob = await prepare(file);
  if (blob === null) {
    return UNREADABLE;
  }
  show(blob);
  return writeEntry(KEY, blob).then(
    () => null,
    () => UNSAVED
  );
};

export const removeNewTabBackground = () => {
  show(undefined);
  return deleteEntry(KEY).catch(() => undefined);
};
