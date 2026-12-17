import { PauseIcon, PlayIcon } from "@phosphor-icons/react";

export function DemoPlayback({
  name,
  paused,
  reduced,
  toggle,
}: {
  readonly name: string;
  readonly paused: boolean;
  readonly reduced: boolean;
  readonly toggle: () => void;
}) {
  return (
    <div className="relative -mt-2 flex h-7 justify-end">
      {reduced ? null : (
        <button
          aria-label={`${paused ? "Resume" : "Pause"} ${name} demo`}
          className="flex size-7 items-center justify-center rounded-control text-ink-muted hover:bg-alpha-4 focus-visible:outline-1 focus-visible:outline-foreground"
          onClick={toggle}
          type="button"
        >
          {paused ? (
            <PlayIcon className="size-3.5" />
          ) : (
            <PauseIcon className="size-3.5" />
          )}
        </button>
      )}
    </div>
  );
}
