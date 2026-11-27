import { cn } from "@avazal/ui/lib/utils";
import { memberName } from "@/chat/directory/chat-directory";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { readableQuote } from "@/documents/canvas/comments/comment-anchors";

export function CanvasCommentQuote({
  className,
  text,
}: {
  readonly className?: string;
  readonly text: string;
}) {
  const { members } = useChatDirectory();
  return (
    <blockquote
      className={cn(
        "border-line-strong border-l-2 pl-2.5 text-ink-muted text-xs leading-4.5",
        className
      )}
    >
      {readableQuote(text, (memberId) => memberName(members, memberId))}
    </blockquote>
  );
}
