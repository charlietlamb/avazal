import { cn } from "@avazal/ui/lib/utils";
import type { KeyedUnfurl } from "@/chat/messages/attachment-runs";
import { UnfurlCard } from "@/components/chat/blocks/unfurl-card";

export function UnfurlList({
  unfurls,
}: {
  readonly unfurls: readonly KeyedUnfurl[];
}) {
  const several = unfurls.length > 1;
  return (
    <div className="@container w-240 max-w-full">
      <div
        className={cn(
          "grid grid-cols-1 gap-2",
          several && "@min-[36rem]:grid-cols-2"
        )}
        data-unfurls={several ? "" : undefined}
      >
        {unfurls.map(({ key, unfurl }) => (
          <UnfurlCard key={key} unfurl={unfurl} />
        ))}
      </div>
    </div>
  );
}
