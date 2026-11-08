import { useAudioPlayer } from "@avazal/ui/lib/media/audio-player-context";
import { useOnePlaying } from "@/components/chat/video/playback/use-one-playing";

export function AudioBehaviour() {
  const { actions, meta } = useAudioPlayer();
  useOnePlaying(meta.store, actions.pause);
  return null;
}
