import { cn } from "@avazal/ui/lib/utils";
import {
  prMergedGlyph,
  prOpenGlyph,
} from "@/ledger/components/icon/glyphs/log-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import type { Lead } from "@/ledger/features/log/describe-event";

const DOT: Readonly<Record<string, string>> = {
  success: "bg-success",
  warning: "bg-warning",
  failure: "bg-destructive",
  neutral: "bg-ink-subtle",
};

export function LogLead({ lead }: { readonly lead: Lead }) {
  if (lead === "pr-merged" || lead === "pr-open") {
    return (
      <Icon
        className="text-ink-subtle"
        glyph={lead === "pr-merged" ? prMergedGlyph : prOpenGlyph}
        size={11}
      />
    );
  }
  return <div className={cn("size-1.5 shrink-0 rounded-[3px]", DOT[lead])} />;
}
