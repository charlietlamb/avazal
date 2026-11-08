import { NoTimes } from "@/components/mail/scheduling/no-times";
import { OfferedTimes } from "@/components/mail/scheduling/offered-times";
import type { OfferedSlot } from "@/mail/compose/meetings/proposed-slots";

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
