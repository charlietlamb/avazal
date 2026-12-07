import { cn } from "@avazal/ui/lib/utils";
import { SlackBlock } from "@/ledger/features/event/slack-block";
import { slackBlocks } from "@/ledger/features/event/slack-markup";

export function SlackText({
  className,
  text,
}: {
  readonly className?: string;
  readonly text: string;
}) {
  return (
    <div
      className={cn(
        "wrap-anywhere flex min-w-0 flex-col gap-2 whitespace-pre-wrap",
        className
      )}
    >
      {slackBlocks(text).map((block, index) => (
        <SlackBlock block={block} key={`${block.kind}:${index}`} />
      ))}
    </div>
  );
}
