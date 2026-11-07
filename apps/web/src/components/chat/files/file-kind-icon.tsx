import type { ChatFile } from "@avazal/schema/chat/messages/message";
import { cn } from "@avazal/ui/lib/utils";
import { fileKindOfFile } from "@/components/chat/files/file-kind";

export function FileKindIcon({
  className,
  file,
}: {
  readonly className?: string;
  readonly file: ChatFile;
}) {
  const { icon: Glyph, tone } = fileKindOfFile(file);
  return (
    <Glyph aria-hidden="true" className={cn("shrink-0", tone, className)} />
  );
}
