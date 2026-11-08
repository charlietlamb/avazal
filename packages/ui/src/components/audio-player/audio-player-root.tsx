import { useMediaSelect } from "@avazal/ui/hooks/media/use-media-select";
import {
  AudioPlayerContext,
  type AudioPlayerValue,
} from "@avazal/ui/lib/media/audio-player-context";
import { mediaActions } from "@avazal/ui/lib/media/media-actions";
import { createMediaStore } from "@avazal/ui/lib/media/media-store";
import { cn } from "@avazal/ui/lib/utils";
import { type ReactNode, useState } from "react";

const flag = (on: boolean) => (on ? "" : undefined);

export function AudioPlayerRoot({
  children,
  className,
  label,
}: {
  readonly children: ReactNode;
  readonly className?: string;
  readonly label: string;
}) {
  const [store] = useState(createMediaStore);
  const [actions] = useState(() => mediaActions(store));
  const paused = useMediaSelect(store, (media) => media.paused);
  const failed = useMediaSelect(store, (media) => media.errorCode !== null);
  const value: AudioPlayerValue = { actions, meta: { label, store } };
  return (
    <AudioPlayerContext value={value}>
      {/* biome-ignore lint/a11y/useSemanticElements: a fieldset would put the player's controls in a form landmark. */}
      <div
        aria-label={label}
        className={cn(
          "group/audio flex h-12 w-100 max-w-full items-center gap-2.5 rounded-md bg-alpha-4 pr-1 pl-2.5 ring-1 ring-border-subtle ring-inset transition-shadow duration-100 focus-within:ring-line-strong hover:ring-line-strong motion-reduce:transition-none",
          className
        )}
        data-audio-player=""
        data-failed={flag(failed)}
        data-paused={flag(paused)}
        data-playing={flag(!paused)}
        role="group"
      >
        {children}
      </div>
    </AudioPlayerContext>
  );
}
