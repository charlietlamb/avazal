import { useMediaSelect } from "@avazal/ui/hooks/media/use-media-select";
import type { MediaActions } from "@avazal/ui/lib/media/media-actions";
import type {
  MediaSnapshot,
  MediaStore,
} from "@avazal/ui/lib/media/media-store";
import { MissingProvider } from "@avazal/ui/lib/missing-provider";
import { createContext, use } from "react";

export interface AudioPlayerValue {
  readonly actions: MediaActions;
  readonly meta: {
    readonly label: string;
    readonly store: MediaStore;
  };
}

export const AudioPlayerContext = createContext<AudioPlayerValue | null>(null);

export function useAudioPlayer(): AudioPlayerValue {
  const value = use(AudioPlayerContext);
  if (value === null) {
    throw new MissingProvider({
      provider: "AudioPlayer",
      message: "AudioPlayer parts must render inside AudioPlayer",
    });
  }
  return value;
}

export function useAudioMedia<T>(select: (media: MediaSnapshot) => T): T {
  return useMediaSelect(useAudioPlayer().meta.store, select);
}
