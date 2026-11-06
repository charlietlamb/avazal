import { useMediaSelect } from "@avazal/ui/hooks/use-media-select";
import {
  AudioPlayerContext,
  type AudioPlayerValue,
} from "@avazal/ui/lib/audio-player-context";
import { mediaActions } from "@avazal/ui/lib/media-actions";
import { createMediaStore } from "@avazal/ui/lib/media-store";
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
          "flex w-100 max-w-full flex-col gap-2 rounded-md bg-alpha-4 py-2.5 pr-2 pl-2.5 ring-1 ring-border-subtle ring-inset",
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
