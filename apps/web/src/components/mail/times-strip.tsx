import { Button } from "@avazal/ui/components/button";
import { cn } from "@avazal/ui/lib/utils";
import { CalendarBlankIcon } from "@phosphor-icons/react";
import { OfferedTimes } from "@/components/mail/offered-times";
import type { OfferedSlot } from "@/mail/proposed-slots";
import { useCalendarGrant } from "@/settings/use-calendar-grant";

function NoTimes({ className }: { readonly className?: string }) {
  const { connected, connect } = useCalendarGrant();
  if (connected === undefined) {
    return null;
  }
  return (
    <section
      aria-label="Times in this draft"
      className={cn("flex items-center gap-3", className)}
    >
      <p className="text-ink-muted text-xs leading-4">
        {connected
          ? "No free time in the window they asked for."
          : "Connect Calendar to offer real times in this draft."}
      </p>
      {connected ? null : (
        <Button
          disabled={connect === undefined}
          onClick={connect}
          size="mail"
          type="button"
          variant="line"
        >
          <CalendarBlankIcon />
          Connect Calendar
        </Button>
      )}
    </section>
  );
}

export function TimesStrip({
  className,
  draftId,
  missing,
  offered,
}: {
  readonly className?: string;
  readonly draftId: string;
  readonly missing: boolean;
  readonly offered: readonly OfferedSlot[];
}) {
  if (missing) {
    return <NoTimes className={className} />;
  }
  if (offered.length === 0) {
    return null;
  }
  return (
    <OfferedTimes className={className} draftId={draftId} offered={offered} />
  );
}
