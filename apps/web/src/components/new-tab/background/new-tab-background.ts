import {
  decodePhoto,
  photoFileProblem,
} from "@/components/chat/profile/photo/decode-photo";
import { deleteEntry, readEntry, writeEntry } from "@/data/device-cache/store";
import { createStore, useStore } from "@/lib/storage/external-store";

const KEY = "new-tab-background";
const MAX_SIDE = 2560;
const QUALITY = 0.9;
const UNREADABLE = "This image could not be opened.";
const UNSAVED = "The background could not be saved on this device.";

const background = createStore<string | null>(null);
let loaded = false;
let changes = 0;

const show = (blob: Blob | undefined) => {
  changes += 1;
  const previous = background.get();
  if (previous !== null) {
    URL.revokeObjectURL(previous);
  }
  background.set(blob === undefined ? null : URL.createObjectURL(blob));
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
  image.close();
  return new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", QUALITY)
  );
};

export const useNewTabBackground = () => useStore(store);

export const uploadNewTabBackground = async (file: File) => {
  const invalid = photoFileProblem(file);
  if (invalid !== null) {
    return invalid;
  }
  const image = await decodePhoto(file).catch(() => UNREADABLE);
  if (typeof image === "string") {
    return image;
  }
  const blob = await shrink(image).catch(() => null);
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
