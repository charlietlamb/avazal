import { cn } from "@avazal/ui/lib/utils";
import type { MessageRefSize } from "@/components/chat/message-ref/message-ref-context";

const SIZE: Record<MessageRefSize, string> = {
  compact: "w-full gap-1 rounded-md px-3 pt-2 pb-2.5",
  timeline: "w-140 max-w-full gap-1.5 rounded-lg px-3.5 pt-2.5 pb-3",
};

export const messageRefSurface = (size: MessageRefSize, className?: string) =>
  cn(
    "relative inset-ring inset-ring-border flex min-w-0 flex-col bg-fill-card text-left",
    SIZE[size],
    className
  );
