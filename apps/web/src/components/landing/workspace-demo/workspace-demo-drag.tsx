import { motionTiming } from "@avazal/ui/lib/motion";
import { CursorIcon } from "@phosphor-icons/react";
import { useEffect, useRef } from "react";
import { HashIcon } from "@/components/chat/chat-icons";

export function WorkspaceDemoDrag({ paused }: { readonly paused: boolean }) {
  const chip = useRef<HTMLDivElement>(null);
  const playback = useRef<Animation | null>(null);

  useEffect(() => {
    const timing = motionTiming("layout-open", "layout");
    const animation = chip.current?.animate(
      [
        { transform: "translate(0, 0)" },
        { transform: "translate(calc(71cqw - 7rem), 2rem)" },
      ],
      { ...timing, duration: timing.duration * 2, fill: "forwards" }
    );
    playback.current = animation ?? null;
    return () => animation?.cancel();
  }, []);

  useEffect(() => {
    if (paused) {
      playback.current?.pause();
    } else {
      playback.current?.play();
    }
  }, [paused]);

  return (
    <div className="pointer-events-none absolute inset-0 z-10 hidden lg:block">
      <div className="absolute inset-y-13 right-2 w-[32%] rounded-control border border-line-strong bg-alpha-4" />
      <div
        className="absolute top-35 left-17 flex items-center gap-2 rounded-control border border-line-strong bg-menu px-3 py-1.5 text-ink text-label shadow-palette xl:left-18"
        ref={chip}
      >
        <HashIcon className="size-3.5" />
        eng
        <CursorIcon
          className="absolute -right-2 -bottom-3 size-5 text-ink drop-shadow-sm"
          weight="fill"
        />
      </div>
    </div>
  );
}
