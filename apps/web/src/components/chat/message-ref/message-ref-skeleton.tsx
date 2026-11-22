import { cn } from "@avazal/ui/lib/utils";
import type { MessageRefSize } from "@/components/chat/message-ref/message-ref-context";
import { messageRefSurface } from "@/components/chat/message-ref/message-ref-styles";

const BAR = "h-2.5 rounded-tile bg-chip";

export function MessageRefSkeleton({
  size,
}: {
  readonly size: MessageRefSize;
}) {
  return (
    <div aria-busy className={messageRefSurface(size)} data-ref-state="loading">
      {size === "timeline" ? (
        <span className="flex h-4 items-center">
          <span className={cn(BAR, "w-16")} />
        </span>
      ) : null}
      <span className="flex h-5 items-center gap-2">
        <span
          className={cn(
            "rounded-tile bg-chip",
            size === "compact" ? "size-4" : "size-5"
          )}
        />
        <span className={cn(BAR, "w-24")} />
      </span>
      <span className="flex h-15 flex-col justify-around">
        <span className={cn(BAR, "w-full")} />
        <span className={cn(BAR, "w-11/12")} />
        <span className={cn(BAR, "w-1/2")} />
      </span>
    </div>
  );
}
