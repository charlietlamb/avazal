import { cn } from "@avazal/ui/lib/utils";

export function RescueDot({ unread }: { readonly unread: boolean }) {
  return (
    <span
      aria-hidden
      className={cn("size-1.5 shrink-0 rounded-full", unread && "bg-unread")}
    />
  );
}
