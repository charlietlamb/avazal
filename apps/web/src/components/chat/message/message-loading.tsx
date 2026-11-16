import { Logo } from "@avazal/ui/components/brand/logo";

export function MessageLoading() {
  return (
    <div
      aria-label="Loading messages"
      className="flex flex-1 items-center justify-center py-10"
      role="status"
    >
      <Logo aria-hidden className="size-16 text-ink-faint" />
    </div>
  );
}
