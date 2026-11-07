import { useAudioPlayer } from "@avazal/ui/lib/media/audio-player-context";
import type { ComponentProps } from "react";

export function AudioPlayerMedia(
  props: Omit<ComponentProps<"audio">, "ref" | "controls" | "children">
) {
  const { store } = useAudioPlayer().meta;
  return <audio ref={store.attach} {...props} />;
}
