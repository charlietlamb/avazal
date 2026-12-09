import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";
import { TruncatedText } from "@/ledger/components/truncated-text/truncated-text";
import { StaffAvatar } from "@/staff/components/staff-avatar";

export function StaffName({
  detail,
  ...avatar
}: ComponentProps<typeof StaffAvatar> & { readonly detail?: string }) {
  return (
    <span className="relative z-1 flex min-w-0 items-center gap-2.5 text-xs">
      <span aria-hidden className="shrink-0">
        <StaffAvatar {...avatar} />
      </span>
      <span className="flex min-w-0 flex-col leading-4">
        <TruncatedText
          className={cn(avatar.size ? "text-ink-body" : "font-medium text-ink")}
        >
          {avatar.name}
        </TruncatedText>
        {detail && <span className="text-ink-muted">{detail}</span>}
      </span>
    </span>
  );
}
