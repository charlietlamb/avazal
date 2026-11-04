import type { MediaActions } from "@avazal/ui/lib/media-actions";
import type { MediaSnapshot, MediaStore } from "@avazal/ui/lib/media-store";
import {
  createContext,
  type RefObject,
  use,
  useSyncExternalStore,
} from "react";

export interface VideoPlayerValue {
  readonly actions: MediaActions & {
    readonly expand: () => void;
    readonly toggleFullscreen: () => void;
  };
  readonly meta: {
    readonly container: RefObject<HTMLDivElement | null>;
    readonly label: string;
    readonly store: MediaStore;
  };
}

export const VideoPlayerContext = createContext<VideoPlayerValue | null>(null);

export function useVideoPlayer(): VideoPlayerValue {
  const value = use(VideoPlayerContext);
  if (value === null) {
    throw new Error("VideoPlayer parts must render inside VideoPlayer");
  }
  return value;
}

export function useMedia<T>(select: (media: MediaSnapshot) => T): T {
  const { store } = useVideoPlayer().meta;
  return useSyncExternalStore(
    store.subscribe,
    () => select(store.get()),
    () => select(store.get())
  );
}
