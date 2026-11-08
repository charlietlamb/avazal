import {
  toggleFullscreen,
  useFullscreen,
} from "@avazal/ui/hooks/media/use-fullscreen";
import { usePlayerKeys } from "@avazal/ui/hooks/media/use-player-keys";
import { usePointerActivity } from "@avazal/ui/hooks/media/use-pointer-activity";
import { mediaActions } from "@avazal/ui/lib/media/media-actions";
import { createMediaStore } from "@avazal/ui/lib/media/media-store";
import {
  VideoPlayerContext,
  type VideoPlayerValue,
} from "@avazal/ui/lib/media/video-player-context";
import { cn } from "@avazal/ui/lib/utils";
import {
  type CSSProperties,
  type ReactNode,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

const SEEK_STEP = 5;
const VOLUME_STEP = 0.1;

const flag = (on: boolean) => (on ? "" : undefined);

export function VideoPlayerRoot({
  children,
  className,
  label,
  onExpand,
  style,
}: {
  readonly children: ReactNode;
  readonly className?: string;
  readonly label: string;
  readonly onExpand?: () => void;
  readonly style?: CSSProperties;
}) {
  const [store] = useState(createMediaStore);
  const container = useRef<HTMLDivElement | null>(null);
  const activity = usePointerActivity(container);
  const fullscreen = useFullscreen(container);
  const paused = useSyncExternalStore(
    store.subscribe,
    () => store.get().paused,
    () => true
  );
  const [media] = useState(() => mediaActions(store));
  const fullscreenToggle = () => toggleFullscreen(container.current);
  const expand = onExpand ?? fullscreenToggle;
  const controls = activity.over && (paused || !activity.idle);
  const value: VideoPlayerValue = {
    actions: {
      ...media,
      expand,
      toggleFullscreen: fullscreenToggle,
    },
    meta: { container, label, store },
  };
  const run = {
    toggle: media.toggle,
    back: () => media.seekBy(-SEEK_STEP),
    forward: () => media.seekBy(SEEK_STEP),
    louder: () => media.setVolume(store.get().volume + VOLUME_STEP),
    quieter: () => media.setVolume(store.get().volume - VOLUME_STEP),
    mute: media.toggleMuted,
    expand,
  };
  usePlayerKeys(container, run);
  return (
    <VideoPlayerContext value={value}>
      {/* biome-ignore lint/a11y/useSemanticElements: a fieldset would put the player's controls in a form landmark. */}
      <div
        aria-label={label}
        className={cn(
          "group/player @container/player relative overflow-hidden bg-black outline-none",
          controls ? null : "data-playing:cursor-none",
          className
        )}
        data-controls={flag(controls)}
        data-fullscreen={flag(fullscreen)}
        data-paused={flag(paused)}
        data-playing={flag(!paused)}
        data-video-player=""
        ref={container}
        role="group"
        style={style}
        tabIndex={-1}
      >
        {children}
      </div>
    </VideoPlayerContext>
  );
}
