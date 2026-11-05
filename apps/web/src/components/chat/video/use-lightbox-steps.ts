import { useKeymap } from "@avazal/ui/hooks/use-keymap";
import { handledElsewhere } from "@/lib/owns-its-keys";

const STEP_KEYS: Readonly<Record<string, -1 | 1>> = {
  ArrowLeft: -1,
  ArrowRight: 1,
};

const insidePlayer = (event: KeyboardEvent) =>
  event.target instanceof Element &&
  event.target.closest("[data-video-player]") !== null;

export function useLightboxSteps({
  index,
  onIndex,
  open,
  total,
}: {
  readonly index: number;
  readonly onIndex: (index: number) => void;
  readonly open: boolean;
  readonly total: number;
}) {
  const stepTo = (delta: -1 | 1) => {
    const next = index + delta;
    return next >= 0 && next < total ? () => onIndex(next) : null;
  };
  useKeymap(
    (event) => {
      const delta = STEP_KEYS[event.key];
      const step = delta === undefined ? null : stepTo(delta);
      step?.();
      return step !== null;
    },
    {
      capture: true,
      enabled: open && total > 1,
      ignore: (event) => handledElsewhere(event) || insidePlayer(event),
    }
  );
  return stepTo;
}
