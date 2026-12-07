import { cn } from "@avazal/ui/lib/utils";
import { plainMessage } from "@/ledger/features/timeline/message-segments";
import { MessageText } from "@/ledger/features/timeline/message-text";

export function TruncatedMessage({
  className,
  text,
}: {
  readonly className?: string;
  readonly text: string;
}) {
  return (
    <span
      className={cn("min-w-0 truncate", className)}
      title={plainMessage(text)}
    >
      <MessageText text={text} />
    </span>
  );
}
