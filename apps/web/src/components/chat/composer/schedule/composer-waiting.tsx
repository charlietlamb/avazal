import { plural } from "@avazal/ui/lib/text/plural";
import { useComposer } from "@/components/chat/composer/frame/composer-context";

const waitingCopy = (failed: number, waiting: number) => {
  if (failed > 0) {
    return `Retry or remove ${plural(failed, "file")}`;
  }
  return waiting > 0 ? `Waiting for ${plural(waiting, "upload")}` : null;
};

export function ComposerWaiting() {
  const { state } = useComposer();
  const copy = waitingCopy(state.failed, state.waiting);
  if (copy === null) {
    return null;
  }
  return (
    <span
      aria-live="polite"
      className="mr-2 min-w-0 truncate text-ink-muted text-xs"
    >
      {copy}
    </span>
  );
}
