import { cn } from "@avazal/ui/lib/utils";
import { messageSegments } from "@/ledger/features/timeline/message-segments";

export function TimelineMessage({ text }: { readonly text: string }) {
  return (
    <p className="mt-2 line-clamp-3 max-w-140 whitespace-pre-line py-0.5 pl-3 text-ink-body text-sm/5.25 shadow-[inset_2px_0_0_var(--color-line-strong)]">
      {messageSegments(text).map((segment, index) => (
        <span
          className={cn(segment.mention && "font-medium text-attention")}
          key={`${index}:${segment.text}`}
        >
          {segment.text}
        </span>
      ))}
    </p>
  );
}
