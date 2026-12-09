import { cn } from "@avazal/ui/lib/utils";
import type { PersonLatest as Latest } from "@/ledger/api/contract/person";
import { TruncatedText } from "@/ledger/components/truncated-text/truncated-text";
import { describeEvent } from "@/ledger/features/people/describe-event";
import { TruncatedMessage } from "@/ledger/features/timeline/truncated-message";

export function PersonLatest({ latest }: { readonly latest: Latest }) {
  const { verb, chip, text } = describeEvent(latest);
  return (
    <span className="flex min-w-0 grow basis-0 items-center gap-1.5 overflow-clip text-label/4.5">
      <span
        className={cn(
          "shrink-0 whitespace-pre",
          chip || text ? "text-ink-muted" : "text-ink-body"
        )}
      >
        {verb}
      </span>
      {chip && (
        <TruncatedText className="shrink text-ink-body">
          {chip.label}
        </TruncatedText>
      )}
      {text && (
        <TruncatedMessage className="grow basis-0 text-ink-muted" text={text} />
      )}
    </span>
  );
}
