import { useEffect, useRef, useState } from "react";
import {
  decodePhoto,
  photoFileProblem,
} from "@/components/chat/profile/photo/decode-photo";
import type { PhotoCrop } from "@/components/chat/profile/photo/photo-crop";

const INITIAL_CROP: PhotoCrop = { zoom: 1, x: 0.5, y: 0.5 };

interface PhotoImageState {
  readonly crop: PhotoCrop;
  readonly error: string | null;
  readonly image: ImageBitmap | null;
  readonly pending: boolean;
}

const EMPTY: PhotoImageState = {
  crop: INITIAL_CROP,
  error: null,
  image: null,
  pending: false,
};

export function usePhotoImage() {
  const [state, setState] = useState(EMPTY);
  const shown = useRef<ImageBitmap | null>(null);
  const attempt = useRef(0);
  useEffect(() => () => shown.current?.close(), []);
  const show = (image: ImageBitmap | null, error: string | null = null) => {
    shown.current?.close();
    shown.current = image;
    setState({ ...EMPTY, error, image });
  };
  const fail = (error: string | null) =>
    setState((current) => ({ ...current, error, pending: false }));
  const pick = (file: File) => {
    const problem = photoFileProblem(file);
    if (problem !== null) {
      fail(problem);
      return;
    }
    show(null);
    setState((current) => ({ ...current, pending: true }));
    attempt.current += 1;
    const mine = attempt.current;
    decodePhoto(file)
      .then((result) => {
        const stale = mine !== attempt.current;
        if (typeof result === "string") {
          if (!stale) {
            fail(result);
          }
        } else if (stale) {
          result.close();
        } else {
          show(result);
        }
      })
      .catch(() => undefined);
  };
  const setCrop = (key: keyof PhotoCrop, value: number) =>
    setState((current) => ({
      ...current,
      crop: { ...current.crop, [key]: value },
    }));
  return {
    ...state,
    clear: () => show(null),
    fail,
    failCrop: (error: string) => show(null, error),
    pick,
    setCrop,
  };
}
