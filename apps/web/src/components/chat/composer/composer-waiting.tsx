import { plural } from "@avazal/ui/lib/plural";
import { useComposer } from "@/components/chat/composer/composer-context";

export function ComposerWaiting() {
  const { state } = useComposer();
  if (state.waiting === 0) {
    return null;
  }
  return (
    <span aria-live="polite" className="mr-2 text-ink-subtle text-xs">
      Waiting for {plural(state.waiting, "upload")}
    </span>
  );
}
