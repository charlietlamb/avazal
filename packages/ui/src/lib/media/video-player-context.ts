import { useMediaSelect } from "@avazal/ui/hooks/media/use-media-select";
import type { MediaActions } from "@avazal/ui/lib/media/media-actions";
import type {
  MediaSnapshot,
  MediaStore,
} from "@avazal/ui/lib/media/media-store";
import { MissingProvider } from "@avazal/ui/lib/missing-provider";
import { createContext, type RefObject, use } from "react";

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
    throw new MissingProvider({
      provider: "VideoPlayer",
      message: "VideoPlayer parts must render inside VideoPlayer",
    });
  }
  return value;
}

export function useMedia<T>(select: (media: MediaSnapshot) => T): T {
  return useMediaSelect(useVideoPlayer().meta.store, select);
}
