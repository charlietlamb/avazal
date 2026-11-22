import { Badge } from "@avazal/ui/components/badge/badge";
import { ENTER_MOTION } from "@avazal/ui/lib/motion";
import { cn } from "@avazal/ui/lib/utils";
import { useState } from "react";
import { RollingCount } from "@/components/chat/feedback/rolling-count";
import { badgeCount } from "@/lib/badge-count";

export function UnreadBadge({ count }: { readonly count: number }) {
  const [shown, setShown] = useState({ count, settled: count > 0 });
  if (count > 0 && count !== shown.count) {
    setShown({ count, settled: shown.settled && shown.count > 0 });
  }
  if (shown.count === 0) {
    return null;
  }
  const leaving = count === 0;
  return (
    <Badge
      aria-hidden={leaving || undefined}
      className={cn(
        ENTER_MOTION,
        shown.settled
          ? "starting:scale-100 starting:opacity-100"
          : "starting:scale-90",
        leaving && "scale-90 opacity-0 duration-exit motion-reduce:scale-100"
      )}
      data-unread-badge=""
      onTransitionEnd={(event) => {
        if (leaving && event.target === event.currentTarget) {
          setShown({ count: 0, settled: false });
        }
      }}
      variant="count"
    >
      <RollingCount count={shown.count} label={badgeCount} />
    </Badge>
  );
}
